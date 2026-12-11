// Modul kasir: tagihan per order, pembayaran, pembatalan, setoran harian,
// dan tagihan instansi. Semua penulisan lewat auditedWrite (AuditLog).
import { auditedWrite } from "@/lib/lab.server";
import { tanggalJakarta } from "@/lib/waktu";
import { kodeDicover, pisahCakupan } from "@/lib/fktp-mitra";
import { lolosSyaratKlinis } from "@/lib/order-status";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);
const angka = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

async function perluKasir(base44) {
  const me = await base44.auth.me();
  const boleh =
    me?.role === "admin" || me?.lab_role === "admin" || me?.lab_role === "kasir";
  if (!boleh) {
    throw Object.assign(
      new Error("Hanya kasir dan admin yang dapat melakukan transaksi pembayaran."),
      { status: 403 }
    );
  }
  return me;
}

async function perluLihatKasir(base44) {
  const me = await base44.auth.me();
  const boleh =
    me?.role === "admin" ||
    ["admin", "kasir", "pimpinan", "mutu"].includes(me?.lab_role);
  if (!boleh) {
    throw Object.assign(new Error("Anda tidak berwenang melihat data kasir."), { status: 403 });
  }
  return me;
}

async function perluPersetujuan(base44) {
  const me = await base44.auth.me();
  const boleh = me?.role === "admin" || ["admin", "pimpinan"].includes(me?.lab_role);
  if (!boleh) {
    throw Object.assign(new Error("Hanya admin atau pimpinan yang dapat menyetujui."), {
      status: 403,
    });
  }
  return me;
}

async function perluAdmin(base44) {
  const me = await base44.auth.me();
  const boleh = me?.role === "admin" || me?.lab_role === "admin";
  if (!boleh) {
    throw Object.assign(new Error("Hanya admin yang dapat mengubah data master kasir."), {
      status: 403,
    });
  }
  return me;
}

/** Item order yang belum masuk tagihan aktif mana pun. */
async function itemBelumDitagih(svc, order_id) {
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "created_date", limit: 300 }
    )
  );
  const bayar = daftar(
    await svc.entities.Payment.filter(
      { order_id, status: { $ne: "dibatalkan" }, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const sudah = new Set(bayar.flatMap((p) => (Array.isArray(p.order_item_ids) ? p.order_item_ids : [])));
  return items.filter((i) => !sudah.has(i.id));
}

/** Rincian tagihan: paket memakai tarif paket, tes satuan memakai tarif tes. */
async function rincianOrder(svc, items) {
  const kodes = [...new Set(items.map((i) => i.test_kode).filter(Boolean))];
  const paketKodes = [...new Set(items.map((i) => i.paket_kode).filter(Boolean))];

  const [tests, paket] = await Promise.all([
    kodes.length
      ? daftar(await svc.entities.Test.filter({ kode: { $in: kodes } }, { limit: 300 }))
      : [],
    paketKodes.length
      ? daftar(await svc.entities.Paket.filter({ kode: { $in: paketKodes } }, { limit: 100 }))
      : [],
  ]);

  const tarifTes = new Map(tests.map((t) => [t.kode, angka(t.tarif)]));
  const petaPaket = new Map(paket.map((p) => [p.kode, p]));

  const rincian = [];
  const perPaket = new Map();
  const itemIds = [];

  for (const it of items) {
    itemIds.push(it.id);
    const pk = it.paket_kode ? petaPaket.get(it.paket_kode) : null;
    if (pk) {
      if (!perPaket.has(pk.kode)) {
        const baris = {
          kode: pk.kode,
          nama: `Paket ${pk.nama}`,
          tarif: angka(pk.tarif),
          item_ids: [],
        };
        perPaket.set(pk.kode, baris);
        rincian.push(baris);
      }
      perPaket.get(pk.kode).item_ids.push(it.id);
      continue;
    }
    rincian.push({
      kode: it.test_kode,
      nama: it.test_nama,
      tarif: tarifTes.get(it.test_kode) ?? 0,
      item_ids: [it.id],
    });
  }

  const total = rincian.reduce((n, r) => n + angka(r.tarif), 0);
  return { rincian, total, itemIds };
}

/** Order FKTP mitra: instansi penanggung + kode tes yang ditanggung (null bila bukan). */
async function cakupanFktp(svc, order) {
  if (order?.penjamin !== "fktp_mitra") return null;
  const instansi = order.fktp_mitra_id
    ? await svc.entities.Instansi.get(order.fktp_mitra_id).catch(() => null)
    : null;
  if (!instansi || instansi.is_deleted) {
    throw new Error("FKTP mitra pada order ini tidak ditemukan di master instansi.");
  }
  return { instansi, kode: kodeDicover(instansi) };
}

async function nomorKwitansi(svc) {
  const bulan = tanggalJakarta(new Date()).slice(0, 7).replace("-", "");
  const ada = daftar(
    await svc.entities.Payment.filter(
      { no_kwitansi: { $regex: `^KW/${bulan}/` } },
      { limit: 500 }
    )
  );
  return `KW/${bulan}/${String(ada.length + 1).padStart(4, "0")}`;
}

/** Muat data tagihan satu order untuk halaman kasir. */
export async function muatKasir(base44, { order_id }) {
  await perluLihatKasir(base44);
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (!order) throw Object.assign(new Error("Order tidak ditemukan"), { status: 404 });

  const belum = await itemBelumDitagih(svc, order_id);
  const { rincian, total } = await rincianOrder(svc, belum);
  const cakupan = await cakupanFktp(svc, order);
  const bagian = pisahCakupan(rincian, cakupan?.kode);

  const [pembayaran, alasan, instansi, setting] = await Promise.all([
    svc.entities.Payment.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-created_date", limit: 50 }
    ),
    svc.entities.AlasanPembebasan.filter(
      { aktif: true, is_deleted: { $ne: true } },
      { sort: "urutan", limit: 100 }
    ),
    svc.entities.Instansi.filter(
      { aktif: true, is_deleted: { $ne: true } },
      { sort: "nama", limit: 200 }
    ),
    svc.entities.Setting.filter({ kunci: "utama" }, { limit: 1 }),
  ]);

  return {
    order,
    rincian,
    total,
    // Order FKTP mitra: bagian yang ditagihkan ke FKTP; sisanya dibayar pasien.
    fktp: cakupan
      ? {
          id: cakupan.instansi.id,
          nama: cakupan.instansi.nama,
          rincian: bagian.fktp,
          total: bagian.totalFktp,
        }
      : null,
    rincianPasien: bagian.pasien,
    totalPasien: bagian.totalPasien,
    jumlahItemBaru: belum.length,
    pembayaran: daftar(pembayaran),
    alasan: daftar(alasan),
    instansi: daftar(instansi),
    setting: daftar(setting)[0] || null,
  };
}

/** Simpan pembayaran satu tagihan order. */
export async function simpanPembayaran(base44, data) {
  const me = await perluKasir(base44);
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(data.order_id);
  if (!order) throw Object.assign(new Error("Order tidak ditemukan"), { status: 404 });
  if (order.status === "batal") throw new Error("Order sudah dibatalkan.");
  if (!["terdaftar", "menunggu_bayar", "sampling"].includes(order.status)) {
    throw new Error("Order tidak berada pada tahap pembayaran.");
  }

  const tutup = daftar(
    await svc.entities.SetoranHarian.filter(
      { tanggal: tanggalJakarta(new Date()), kasir_email: me.email, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  if (tutup.length) {
    throw new Error("Kas hari ini sudah ditutup. Hubungi admin untuk koreksi.");
  }

  // Cek syarat sampling lebih dulu agar tidak ada pembayaran tercatat tanpa order berpindah.
  if (["terdaftar", "menunggu_bayar"].includes(order.status) && !lolosSyaratKlinis(order)) {
    throw new Error(
      "Order belum dapat masuk sampling: lengkapi identitas peminta, keterangan klinis, dan hasil klarifikasi pengantar."
    );
  }

  const belum = await itemBelumDitagih(svc, order.id);
  if (!belum.length) throw new Error("Tidak ada pemeriksaan yang perlu ditagihkan.");
  const { rincian } = await rincianOrder(svc, belum);

  // FKTP mitra: tes yang ditanggung FKTP otomatis ditagihkan ke FKTP (tarif umum),
  // sisanya dibayar pasien dengan jenis pembayaran yang dipilih kasir.
  const cakupan = await cakupanFktp(svc, order);
  const bagian = pisahCakupan(rincian, cakupan?.kode);
  const barisPasien = bagian.pasien;
  const total = bagian.totalPasien;

  let status = "lunas";
  let diterima = total;
  let kembalian = 0;
  let metode = data.metode || "";
  let referensi = String(data.no_referensi || "").trim();
  let alasanNama = "";
  let instansiNama = "";

  if (!barisPasien.length) {
    // Semua tes ditanggung FKTP: tidak ada pembayaran pasien.
  } else if (data.jenis_bayar === "bayar_langsung") {
    if (!["tunai", "qris", "transfer"].includes(metode)) {
      throw new Error("Pilih metode pembayaran.");
    }
    if (metode === "tunai") {
      diterima = angka(data.jumlah_diterima);
      if (diterima < total) throw new Error("Jumlah uang diterima kurang dari total tagihan.");
      kembalian = diterima - total;
      referensi = "";
    } else {
      if (!referensi) throw new Error("Nomor referensi wajib diisi untuk pembayaran non-tunai.");
      diterima = total;
      kembalian = 0;
    }
  } else if (data.jenis_bayar === "dibebaskan") {
    const alasan = await svc.entities.AlasanPembebasan.get(data.alasan_pembebasan_id).catch(
      () => null
    );
    if (!alasan) throw new Error("Pilih alasan pembebasan.");
    if (!String(data.pemberi_persetujuan || "").trim()) {
      throw new Error("Nama pemberi persetujuan pembebasan wajib diisi.");
    }
    alasanNama = alasan.nama;
    status = "dibebaskan";
    diterima = 0;
    kembalian = 0;
    metode = "";
    referensi = "";
  } else if (data.jenis_bayar === "tagihan_instansi") {
    const instansi = await svc.entities.Instansi.get(data.instansi_id).catch(() => null);
    if (!instansi) throw new Error("Pilih instansi penanggung jawab.");
    instansiNama = instansi.nama;
    status = "ditagihkan";
    diterima = 0;
    kembalian = 0;
    metode = "";
    referensi = "";
  } else {
    throw new Error("Jenis pembayaran tidak dikenal.");
  }

  const waktu = new Date().toISOString();
  const dasar = {
    order_id: order.id,
    no_lab: order.no_lab,
    patient_id: order.patient_id,
    nama_pasien: order.nama_pasien,
    kasir_email: me.email,
    waktu_bayar: waktu,
    bukti_bayar: "",
    bukti_bayar_nama: "",
    alasan_pembebasan_id: "",
    alasan_pembebasan_nama: "",
    keterangan_bebas: "",
    pemberi_persetujuan: "",
  };
  const isiBaris = (rows) => ({
    rincian: rows.map((r) => ({ kode: r.kode, nama: r.nama, tarif: r.tarif })),
    order_item_ids: rows.flatMap((r) => r.item_ids || []),
    subtotal: rows.reduce((n, r) => n + angka(r.tarif), 0),
    total: rows.reduce((n, r) => n + angka(r.tarif), 0),
  });

  const hasil = [];

  if (bagian.fktp.length) {
    const no_kwitansi = await nomorKwitansi(svc);
    const { id } = await auditedWrite(base44, {
      tabel: "Payment",
      aksi: "create",
      me,
      data: {
        ...dasar,
        ...isiBaris(bagian.fktp),
        jenis_bayar: "tagihan_instansi",
        metode: "",
        jumlah_diterima: 0,
        kembalian: 0,
        no_referensi: String(order.no_rujukan || "").trim(),
        no_kwitansi,
        status: "ditagihkan",
        instansi_id: cakupan.instansi.id,
        instansi_nama: cakupan.instansi.nama,
      },
    });
    hasil.push({ id, no_kwitansi, status: "ditagihkan", total: bagian.totalFktp });
  }

  if (barisPasien.length) {
    const no_kwitansi = await nomorKwitansi(svc);
    const { id } = await auditedWrite(base44, {
      tabel: "Payment",
      aksi: "create",
      me,
      data: {
        ...dasar,
        ...isiBaris(barisPasien),
        jenis_bayar: data.jenis_bayar,
        metode,
        jumlah_diterima: diterima,
        kembalian,
        no_referensi: referensi,
        bukti_bayar: data.bukti_bayar || "",
        bukti_bayar_nama: data.bukti_bayar_nama || "",
        no_kwitansi,
        status,
        alasan_pembebasan_id:
          data.jenis_bayar === "dibebaskan" ? data.alasan_pembebasan_id : "",
        alasan_pembebasan_nama: alasanNama,
        keterangan_bebas:
          data.jenis_bayar === "dibebaskan" ? String(data.keterangan_bebas || "").trim() : "",
        pemberi_persetujuan:
          data.jenis_bayar === "dibebaskan" ? String(data.pemberi_persetujuan || "").trim() : "",
        instansi_id: data.jenis_bayar === "tagihan_instansi" ? data.instansi_id : "",
        instansi_nama: instansiNama,
      },
    });
    hasil.push({ id, no_kwitansi, status, total });
  }

  // Status bayar order mengikuti bagian pasien; bila semua ditanggung FKTP → ditagihkan.
  const statusOrder = barisPasien.length ? status : "ditagihkan";
  const ubahOrder = { status_bayar: statusOrder };
  if (["terdaftar", "menunggu_bayar"].includes(order.status)) ubahOrder.status = "sampling";
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: ubahOrder,
  });

  // Kwitansi yang ditampilkan: milik pasien bila ada, selain itu tagihan FKTP.
  const utama = hasil[hasil.length - 1];
  return {
    id: utama.id,
    no_kwitansi: utama.no_kwitansi,
    status: statusOrder,
    total: utama.total,
    pembayaran: hasil,
  };
}

/** Kasir mengajukan pembatalan pembayaran (perlu persetujuan admin/pimpinan). */
export async function ajukanPembatalan(base44, { payment_id, alasan, refund }) {
  const me = await perluKasir(base44);
  const svc = base44.asServiceRole;
  const p = await svc.entities.Payment.get(payment_id);
  if (p.status === "dibatalkan") throw new Error("Pembayaran sudah dibatalkan.");
  if (p.batal_status === "diajukan") throw new Error("Pengajuan pembatalan masih menunggu persetujuan.");

  const order = await svc.entities.Order.get(p.order_id).catch(() => null);
  const sampelSudah = ["sampling", "diterima", "diperiksa", "selesai", "diserahkan"].includes(
    order?.status
  );
  const admin = me.role === "admin" || me.lab_role === "admin";
  if (sampelSudah && !admin) {
    throw new Error("Sampel sudah diambil — pembatalan harus diajukan dan disetujui admin.");
  }

  const nilai = angka(refund);
  if (nilai < 0 || nilai > angka(p.total)) {
    throw new Error("Jumlah refund tidak boleh melebihi total pembayaran.");
  }

  await auditedWrite(base44, {
    tabel: "Payment",
    aksi: "update",
    id: p.id,
    me,
    data: {
      batal_status: "diajukan",
      batal_alasan: String(alasan).trim(),
      batal_diajukan_oleh: me.email,
      batal_diajukan_waktu: new Date().toISOString(),
      refund: nilai,
    },
  });

  return { id: p.id };
}

/** Admin/pimpinan menyetujui atau menolak pembatalan. */
export async function setujuiPembatalan(base44, { payment_id, setuju }) {
  const me = await perluPersetujuan(base44);
  const svc = base44.asServiceRole;
  const p = await svc.entities.Payment.get(payment_id);
  if (p.batal_status !== "diajukan") throw new Error("Tidak ada pengajuan pembatalan.");

  const waktu = new Date().toISOString();
  await auditedWrite(base44, {
    tabel: "Payment",
    aksi: "update",
    id: p.id,
    me,
    alur_kasir: true,
    data: {
      batal_status: setuju ? "disetujui" : "ditolak",
      batal_disetujui_oleh: me.email,
      batal_disetujui_waktu: waktu,
      status: setuju ? "dibatalkan" : p.status,
    },
  });

  if (setuju) {
    const order = await svc.entities.Order.get(p.order_id).catch(() => null);
    if (order) {
      const lain = daftar(
        await svc.entities.Payment.filter(
          {
            order_id: order.id,
            status: { $in: ["lunas", "dibebaskan", "ditagihkan"] },
            is_deleted: { $ne: true },
          },
          { limit: 1 }
        )
      );
      await auditedWrite(base44, {
        tabel: "Order",
        aksi: "update",
        id: order.id,
        me,
        alur_kasir: true,
        data: {
          status_bayar: lain.length ? order.status_bayar : "belum_bayar",
          ...(lain.length
            ? {}
            : { status: order.status === "sampling" ? "menunggu_bayar" : order.status }),
        },
      });
    }
  }

  return { id: p.id, status: setuju ? "dibatalkan" : "ditolak" };
}

/** Rekap transaksi satu tanggal (opsional per kasir). */
export async function rekapKas(base44, { tanggal, kasir_email }) {
  await perluLihatKasir(base44);
  const svc = base44.asServiceRole;
  const mulai = new Date(`${tanggal}T00:00:00+07:00`).toISOString();
  const akhir = new Date(`${tanggal}T23:59:59.999+07:00`).toISOString();

  const rows = daftar(
    await svc.entities.Payment.filter(
      { waktu_bayar: { $gte: mulai, $lte: akhir }, is_deleted: { $ne: true } },
      { sort: "-waktu_bayar", limit: 500 }
    )
  );
  const kasir = kasir_email ? rows.filter((r) => r.kasir_email === kasir_email) : rows;

  const ringkas = {
    tunai: 0,
    qris: 0,
    transfer: 0,
    pembebasan_nilai: 0,
    tagihan_instansi: 0,
    pembatalan: 0,
    jumlah_transaksi: 0,
  };

  for (const r of kasir) {
    if (r.status === "dibatalkan") {
      ringkas.pembatalan += angka(r.refund);
      continue;
    }
    ringkas.jumlah_transaksi += 1;
    if (r.jenis_bayar === "bayar_langsung") {
      if (r.metode === "tunai") ringkas.tunai += angka(r.total);
      if (r.metode === "qris") ringkas.qris += angka(r.total);
      if (r.metode === "transfer") ringkas.transfer += angka(r.total);
    }
    if (r.jenis_bayar === "dibebaskan") ringkas.pembebasan_nilai += angka(r.total);
    if (r.jenis_bayar === "tagihan_instansi") ringkas.tagihan_instansi += angka(r.total);
  }

  const total = ringkas.tunai + ringkas.qris + ringkas.transfer;
  const setoran = daftar(
    await svc.entities.SetoranHarian.filter(
      {
        tanggal,
        ...(kasir_email ? { kasir_email } : {}),
        is_deleted: { $ne: true },
      },
      { sort: "-waktu_tutup", limit: 50 }
    )
  );

  return { tanggal, baris: kasir, ringkas: { ...ringkas, total }, setoran };
}

/** Tutup kas: simpan rekap harian dan kunci transaksi tanggal itu. */
export async function tutupKas(base44, data) {
  const me = await perluKasir(base44);
  const svc = base44.asServiceRole;
  const kasir_email = data.kasir_email || me.email;

  const ada = daftar(
    await svc.entities.SetoranHarian.filter(
      { tanggal: data.tanggal, kasir_email, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  if (ada.length) throw new Error("Kas tanggal ini untuk kasir tersebut sudah ditutup.");

  const { ringkas } = await rekapKas(base44, { tanggal: data.tanggal, kasir_email });

  const { id } = await auditedWrite(base44, {
    tabel: "SetoranHarian",
    aksi: "create",
    me,
    data: {
      tanggal: data.tanggal,
      kasir_email,
      rincian: {
        tunai: ringkas.tunai,
        qris: ringkas.qris,
        transfer: ringkas.transfer,
        pembebasan_nilai: ringkas.pembebasan_nilai,
        tagihan_instansi: ringkas.tagihan_instansi,
        pembatalan: ringkas.pembatalan,
        jumlah_transaksi: ringkas.jumlah_transaksi,
      },
      total: ringkas.total,
      total_setor_tunai: ringkas.tunai,
      no_sts: String(data.no_sts || "").trim(),
      bukti_setor: data.bukti_setor || "",
      bukti_setor_nama: data.bukti_setor_nama || "",
      waktu_tutup: new Date().toISOString(),
    },
  });

  return { id, ringkas };
}

/** Master alasan pembebasan (admin). */
export async function simpanAlasanPembebasan(base44, data) {
  const me = await perluAdmin(base44);
  return auditedWrite(base44, {
    tabel: "AlasanPembebasan",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: {
      nama: String(data.nama).trim(),
      keterangan: String(data.keterangan || "").trim(),
      aktif: data.aktif !== false,
      urutan: angka(data.urutan),
    },
  });
}

/** Master instansi penjamin (admin). */
export async function simpanInstansi(base44, data) {
  const me = await perluAdmin(base44);
  return auditedWrite(base44, {
    tabel: "Instansi",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: {
      nama: String(data.nama).trim(),
      alamat: String(data.alamat || "").trim(),
      kontak: String(data.kontak || "").trim(),
      jenis: data.jenis === "fktp_mitra" ? "fktp_mitra" : "umum",
      kode_faskes: data.jenis === "fktp_mitra" ? String(data.kode_faskes || "").trim() : "",
      tes_dicover:
        data.jenis === "fktp_mitra"
          ? [...new Set((data.tes_dicover || []).map((k) => String(k).trim()).filter(Boolean))]
          : [],
      aktif: data.aktif !== false,
    },
  });
}

/** Buat dokumen tagihan instansi untuk satu periode. */
export async function buatTagihanInstansi(base44, { instansi_id, periode }) {
  const me = await perluKasir(base44);
  const svc = base44.asServiceRole;

  const instansi = await svc.entities.Instansi.get(instansi_id).catch(() => null);
  if (!instansi) throw new Error("Instansi tidak ditemukan.");

  const mulai = new Date(`${periode}-01T00:00:00+07:00`).toISOString();
  const [tahun, bulan] = periode.split("-").map(Number);
  const akhir = new Date(
    Date.UTC(tahun, bulan, 0, 23, 59, 59, 999) - 7 * 3600 * 1000
  ).toISOString();

  const rows = daftar(
    await svc.entities.Payment.filter(
      {
        instansi_id,
        jenis_bayar: "tagihan_instansi",
        status: "ditagihkan",
        is_deleted: { $ne: true },
        waktu_bayar: { $gte: mulai, $lte: akhir },
      },
      { sort: "waktu_bayar", limit: 500 }
    )
  );
  const belum = rows.filter((r) => !r.tagihan_instansi_id);
  if (!belum.length) throw new Error("Tidak ada tagihan instansi yang belum ditagihkan pada periode ini.");

  const nomorBulan = periode.replace("-", "");
  const ada = daftar(
    await svc.entities.TagihanInstansi.filter(
      { nomor: { $regex: `^TI/${nomorBulan}/` } },
      { limit: 500 }
    )
  );
  const nomor = `TI/${nomorBulan}/${String(ada.length + 1).padStart(4, "0")}`;
  const total = belum.reduce((n, r) => n + angka(r.total), 0);

  const { id } = await auditedWrite(base44, {
    tabel: "TagihanInstansi",
    aksi: "create",
    me,
    data: {
      nomor,
      instansi_id,
      instansi_nama: instansi.nama,
      periode,
      tanggal: tanggalJakarta(new Date()),
      daftar: belum.map((r) => ({
        order_id: r.order_id,
        no_lab: r.no_lab,
        nama_pasien: r.nama_pasien,
        no_kwitansi: r.no_kwitansi,
        total: angka(r.total),
      })),
      total,
      status: "draf",
    },
  });

  for (const r of belum) {
    await auditedWrite(base44, {
      tabel: "Payment",
      aksi: "update",
      id: r.id,
      me,
      data: { tagihan_instansi_id: id },
    });
  }

  return { id, nomor, total };
}

/** Ubah status / penandaan pembayaran dokumen tagihan instansi. */
export async function ubahTagihanInstansi(base44, data) {
  const me = await perluKasir(base44);
  return auditedWrite(base44, {
    tabel: "TagihanInstansi",
    aksi: "update",
    id: data.id,
    me,
    data: {
      status: data.status,
      tanggal_kirim: data.status === "terkirim" ? data.tanggal_kirim || tanggalJakarta(new Date()) : undefined,
      tanggal_bayar: data.status === "lunas" ? data.tanggal_bayar || tanggalJakarta(new Date()) : undefined,
      metode: data.status === "lunas" ? data.metode || "" : undefined,
      no_referensi: data.status === "lunas" ? String(data.no_referensi || "").trim() : undefined,
    },
  });
}