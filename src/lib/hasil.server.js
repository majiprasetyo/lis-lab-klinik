// Alur hasil pemeriksaan: input, verifikasi, validasi, koreksi, dan lapor kritis.
// Semua penulisan lewat auditedWrite (waktu & pelaku diisi server).
import { tanpaSpesimen } from "@/lib/spesimen";
import { auditedWrite, catatAudit, wajibPetugas } from "@/lib/lab.server";
import { bolehSelesaikan } from "@/lib/selesai.server";
import { cekBlokirQc } from "@/lib/qc.server";
import { picuWaOtomatisOrder } from "@/lib/whatsapp.server";
import { picuPcareOtomatisOrder } from "@/lib/pcare-bridging.server";
import { picuSatusehatOtomatisOrder } from "@/lib/satusehat.server";
import { sisaHari } from "@/lib/format";
import {
  diLuarLinearitas,
  hitungFlag,
  pilihKritis,
  pilihRujukan,
  ringkasValidasiOrder,
  teksHasil,
  teksLinearitas,
  teksRujukan,
  urutkanItemHasil,
  usiaHari,
} from "@/lib/hasil";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function angkaAtauNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function satu(svc, tabel, query) {
  const rows = daftar(await svc.entities[tabel].filter(query, { limit: 1 }));
  return rows[0] || null;
}

function tolakAkses(pesan) {
  return Object.assign(new Error(pesan), { status: 403 });
}

/** Master pemeriksaan, nilai rujukan, dan nilai kritis untuk kode tertentu. */
async function konfigurasi(svc, kodes) {
  const uniq = [...new Set((kodes || []).filter(Boolean))];
  if (!uniq.length) return { test: {}, ranges: {}, kritis: {} };
  const [tests, ranges, kritis] = await Promise.all([
    daftar(
      await svc.entities.Test.filter(
        { kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
    daftar(
      await svc.entities.ReferenceRange.filter(
        { test_kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
    daftar(
      await svc.entities.CriticalValue.filter(
        { test_kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
  ]);
  const kelompok = (arr, key) => {
    const map = {};
    arr.forEach((x) => {
      const k = x[key];
      if (!map[k]) map[k] = [];
      map[k].push(x);
    });
    return map;
  };
  return {
    test: Object.fromEntries(tests.map((t) => [t.kode, t])),
    ranges: kelompok(ranges, "test_kode"),
    kritis: kelompok(kritis, "test_kode"),
  };
}

/** SIP validator harus masih berlaku pada data Staff miliknya. */
export async function cekSip(svc, email) {
  if (!email) return { ok: false, alasan: "Email pengguna tidak diketahui." };
  const staff = await satu(svc, "Staff", { user_email: email, is_deleted: { $ne: true } });
  if (!staff) {
    return { ok: false, alasan: "Data Pegawai untuk akun ini belum ada. Minta admin menambahkannya di menu Data Pegawai." };
  }
  if (!staff.no_sip) return { ok: false, alasan: "Nomor SIP belum diisi di menu Data Pegawai." };
  const sisa = sisaHari(staff.sip_berlaku);
  if (sisa === null) {
    return { ok: false, alasan: "Masa berlaku SIP belum diisi di menu Data Pegawai." };
  }
  if (sisa < 0) {
    return { ok: false, alasan: `SIP kedaluwarsa ${Math.abs(sisa)} hari. Perbarui di menu Data Pegawai.` };
  }
  return {
    ok: true,
    no_sip: staff.no_sip,
    sip_berlaku: staff.sip_berlaku,
    sisa,
    nama: staff.nama,
  };
}

function nilaiFinal({ test, rujukan, kritis, angka, teks }) {
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const hasil = hitungFlag({ test, angka, teks, rujukan, kritis });
  return {
    nilai_angka: kualitatif ? null : angka,
    nilai_teks: kualitatif ? String(teks || "").trim() : "",
    flag: hasil.flag,
    is_kritis: hasil.isKritis,
    satuan: test?.satuan || "",
    teks_rujukan_dipakai: teksRujukan(rujukan),
  };
}

function cekLinier(test, angka, catatan, nama) {
  if (!diLuarLinearitas(test, angka)) return;
  if (String(catatan || "").trim()) return;
  throw new Error(
    `Nilai ${nama} (${angka}) di luar batas linearitas ${teksLinearitas(test)} — isi kolom catatan, misalnya pengenceran.`
  );
}

/** Hasil terakhir pasien untuk tes yang sama dari order lain (delta check). */
async function hasilSebelumnya(svc, patientIds, kodes, kecualiOrderIds = []) {
  if (!patientIds.length || !kodes.length) return {};
  const rows = daftar(
    await svc.entities.Result.filter(
      {
        patient_id: { $in: patientIds },
        test_kode: { $in: kodes },
        is_deleted: { $ne: true },
        status: { $ne: "direvisi" },
      },
      { sort: "-waktu_hasil", limit: 2000 }
    )
  );
  const kecuali = new Set(kecualiOrderIds);
  const map = {};
  rows.forEach((h) => {
    if (kecuali.has(h.order_id)) return;
    const k = `${h.patient_id}|${h.test_kode}`;
    if (!map[k]) map[k] = h;
  });
  return map;
}

function rakitItem(order, item, hasil, konf, usia, prevMap) {
  const test = konf.test[item.test_kode] || null;
  const rujukan = pilihRujukan(konf.ranges[item.test_kode] || [], {
    jk: order.jenis_kelamin,
    usiaHari: usia,
  });
  const kritis = pilihKritis(konf.kritis[item.test_kode] || [], usia);
  return {
    ...item,
    test,
    rujukan,
    kritis,
    rujukanTeks: teksRujukan(rujukan),
    hasil: hasil || null,
    sebelumnya: prevMap[`${order.patient_id}|${item.test_kode}`] || null,
  };
}

/** Selaraskan status order: diperiksa selama ada hasil, selesai bila semua valid & kritis dilapor. */
async function selaraskanStatusOrder(base44, me, order) {
  if (!order) return null;
  if (["batal", "perlu_sampel_ulang"].includes(order.status)) return order.status;
  const svc = base44.asServiceRole;
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id: order.id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  if (!hasil.length) return order.status;

  const semuaValid =
    items.length > 0 &&
    items.every((it) => hasil.some((h) => h.order_item_id === it.id && h.status === "divalidasi"));
  let target = "diperiksa";
  if (semuaValid) {
    const cek = await bolehSelesaikan(svc, order.id);
    target = cek.ok ? "selesai" : "diperiksa";
  }
  // Sebagian hasil sudah divalidasi (mis. kimia selesai, mikrobiologi masih berjalan):
  // ditandai agar daftar kerja / serah hasil menampilkan "Sebagian selesai" & hasil sementara.
  const sebagian = !semuaValid && hasil.some((h) => h.status === "divalidasi");
  if (order.status === target && !!order.hasil_sebagian === sebagian) return target;
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: { status: target, hasil_sebagian: sebagian },
    alur_spesimen: true,
  });
  if (target === "selesai" && order.status !== "selesai") {
    void picuWaOtomatisOrder(base44, { order_id: order.id, event: "hasil_valid" });
    void picuPcareOtomatisOrder(base44, { order_id: order.id, me });
    void picuSatusehatOtomatisOrder(base44, { order_id: order.id, me });
  }
  return target;
}

/** Data satu order untuk halaman input hasil / validasi. */
export async function muatHasilKerja(base44, { order_id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  const [items, semuaHasil, specimens, laporan, sip] = await Promise.all([
    svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "bagian", limit: 200 }
    ),
    svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-versi", limit: 300 }
    ),
    svc.entities.Specimen.filter({ order_id, is_deleted: { $ne: true } }, { limit: 100 }),
    svc.entities.CriticalReport.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 }),
    cekSip(svc, me?.email),
  ]);

  const daftarItem = daftar(items);
  const daftarHasil = daftar(semuaHasil);
  const aktif = daftarHasil.filter((h) => h.status !== "direvisi");
  const perItem = new Map();
  aktif.forEach((h) => {
    const ada = perItem.get(h.order_item_id);
    if (!ada || (h.versi || 1) > (ada.versi || 1)) perItem.set(h.order_item_id, h);
  });
  const konf = await konfigurasi(
    svc,
    daftarItem.map((i) => i.test_kode)
  );
  const usia = usiaHari(order.tgl_lahir);
  const prev = await hasilSebelumnya(
    svc,
    [order.patient_id].filter(Boolean),
    daftarItem.map((i) => i.test_kode),
    [order_id]
  );
  const normJenis = (v) => String(v || "").trim().toLowerCase();
  const terima = new Set(
    daftar(specimens)
      .filter((s) => s.status === "diterima" || s.status === "dibuang" || s.status === "sudah_diambil")
      .map((s) => normJenis(s.jenis_spesimen))
      .filter(Boolean)
  );
  const petaLaporan = new Map(daftar(laporan).map((l) => [l.result_id, l]));

  // Lot reagen terakhir per tes (order lain) — saran awal agar analis tidak mengetik ulang.
  const lotTerakhir = new Map();
  const kodeTes = [...new Set(daftarItem.map((i) => i.test_kode).filter(Boolean))];
  if (kodeTes.length) {
    const terakhir = daftar(
      await svc.entities.Result.filter(
        {
          test_kode: { $in: kodeTes },
          lot_reagen: { $exists: true, $ne: "" },
          is_deleted: { $ne: true },
        },
        { sort: "-created_date", limit: 500 }
      ).catch(() => [])
    );
    terakhir.forEach((h) => {
      const lot = String(h.lot_reagen || "").trim();
      if (lot && !lotTerakhir.has(h.test_kode)) lotTerakhir.set(h.test_kode, lot);
    });
  }

  return {
    order,
    me: { email: me?.email, role: me?.role, lab_role: me?.lab_role },
    sip,
    items: urutkanItemHasil(
      daftarItem.map((it) => {
        const hasil = perItem.get(it.id) || null;
        const jenisItem = normJenis(it.jenis_spesimen);
        return {
          ...rakitItem(order, it, hasil, konf, usia, prev),
          spesimenDiterima:
            tanpaSpesimen(it.jenis_spesimen) ||
            (jenisItem ? terima.has(jenisItem) : terima.size > 0),
          laporan: hasil ? petaLaporan.get(hasil.id) || null : null,
          lot_terakhir: lotTerakhir.get(it.test_kode) || "",
          riwayat: daftarHasil
            .filter((h) => h.order_item_id === it.id)
            .sort((a, b) => (b.versi || 1) - (a.versi || 1)),
        };
      })
    ),
  };
}

/** Simpan hasil satu order sekaligus (status: diperiksa). */
export async function simpanHasil(base44, { order_id, hasil }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "analis")) {
    throw tolakAkses("Hanya analis yang dapat mengisi hasil pemeriksaan.");
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (order.status === "batal") throw new Error("Order dibatalkan — hasil tidak dapat diisi.");

  const items = daftar(
    await svc.entities.OrderItem.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 })
  );
  const petaItem = new Map(items.map((i) => [i.id, i]));
  const konf = await konfigurasi(
    svc,
    items.map((i) => i.test_kode)
  );
  const usia = usiaHari(order.tgl_lahir);
  const lama = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const petaHasil = new Map(lama.map((h) => [h.order_item_id, h]));

  // Penguncian hasil (PM 1.7): hanya bila pengaturan diaktifkan.
  await cekBlokirQc(svc, {
    tests: konf.test,
    kodes: (hasil || []).map((h) => petaItem.get(h.order_item_id)?.test_kode).filter(Boolean),
  });

  const now = new Date().toISOString();
  let jumlah = 0;

  for (const masuk of hasil || []) {
    const item = petaItem.get(masuk.order_item_id);
    if (!item) continue;
    const test = konf.test[item.test_kode] || null;
    const kualitatif = test?.tipe_hasil === "kualitatif";
    const angka = angkaAtauNull(masuk.nilai_angka);
    const teks = String(masuk.nilai_teks || "").trim();
    if (kualitatif ? !teks : angka === null) continue;

    const ada = petaHasil.get(item.id);
    if (ada && ada.status === "divalidasi") {
      throw new Error(`Hasil ${item.test_nama} sudah divalidasi — gunakan Koreksi.`);
    }
    if (ada && ada.status === "diverifikasi") {
      throw new Error(`Hasil ${item.test_nama} sudah diverifikasi dan tidak dapat diubah.`);
    }
    if (!kualitatif) cekLinier(test, angka, masuk.catatan, item.test_nama);

    const rujukan = pilihRujukan(konf.ranges[item.test_kode] || [], {
      jk: order.jenis_kelamin,
      usiaHari: usia,
    });
    const kritis = pilihKritis(konf.kritis[item.test_kode] || [], usia);
    const nilai = nilaiFinal({ test, rujukan, kritis, angka, teks });
    const data = {
      order_item_id: item.id,
      order_id,
      patient_id: order.patient_id,
      no_lab: order.no_lab,
      test_kode: item.test_kode,
      test_nama: item.test_nama,
      bagian: item.bagian || "",
      ...nilai,
      alat: String(masuk.alat || "").trim(),
      lot_reagen: String(masuk.lot_reagen || "").trim(),
      catatan: String(masuk.catatan || "").trim(),
      pemeriksa_email: me.email,
      pemeriksa_staff_id: me.petugas?.staff_id || "",
      pemeriksa_nama: me.petugas?.nama || "",
      waktu_hasil: now,
      status: "diperiksa",
      versi: ada?.versi || 1,
    };

    if (ada) {
      await auditedWrite(base44, { tabel: "Result", aksi: "update", id: ada.id, me, data });
    } else {
      await auditedWrite(base44, { tabel: "Result", aksi: "create", me, data });
    }
    if (item.status !== "diperiksa") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "diperiksa" },
      });
    }
    jumlah += 1;
  }

  if (!jumlah) throw new Error("Belum ada nilai hasil yang diisi.");
  await selaraskanStatusOrder(base44, me, order);
  return { jumlah };
}

/**
 * Verifikasi hasil yang sudah diisi (status diperiksa). Tidak menunggu seluruh pemeriksaan
 * terisi: bagian yang selesai lebih dulu (mis. kimia) boleh diverifikasi sementara mikrobiologi
 * masih berjalan. Bila pengaturan `verifikator_beda` aktif, pemeriksa tidak boleh memverifikasi
 * hasilnya sendiri.
 */
export async function verifikasiHasil(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "analis")) {
    throw tolakAkses("Hanya analis yang dapat memverifikasi hasil.");
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  const items = daftar(
    await svc.entities.OrderItem.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 })
  );
  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const target = hasil.filter((h) => h.status === "diperiksa");
  if (!target.length) throw new Error("Tidak ada hasil yang menunggu verifikasi.");

  const setting = daftar(
    await svc.entities.Setting.filter(
      { kunci: "laboratorium", is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (setting?.verifikator_beda) {
    const sendiri = target.filter((h) => h.pemeriksa_email && h.pemeriksa_email === me.email);
    if (sendiri.length) {
      throw new Error(
        `Verifikasi harus oleh ATLM lain (pengaturan aktif): ${sendiri.length} hasil diperiksa oleh Anda sendiri.`
      );
    }
  }

  const now = new Date().toISOString();
  for (const h of target) {
    await auditedWrite(base44, {
      tabel: "Result",
      aksi: "update",
      id: h.id,
      me,
      data: {
        status: "diverifikasi",
        verifikator_email: me.email,
        verifikator_staff_id: me.petugas?.staff_id || "",
        verifikator_nama: me.petugas?.nama || "",
        waktu_verifikasi: now,
      },
    });
    const item = items.find((i) => i.id === h.order_item_id);
    if (item && item.status !== "diverifikasi" && item.status !== "divalidasi") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "diverifikasi" },
      });
    }
  }
  await selaraskanStatusOrder(base44, me, order);
  return { jumlah: target.length };
}

/** Validasi seluruh hasil order — wajib SIP berlaku pada data Staff validator. */
export async function validasiHasil(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "validator")) {
    throw tolakAkses("Hanya validator yang dapat memvalidasi hasil.");
  }
  const svc = base44.asServiceRole;
  const sip = await cekSip(svc, me.email);
  if (!sip.ok) throw tolakAkses(`Validasi tidak dapat dilakukan: ${sip.alasan}`);

  const order = await svc.entities.Order.get(order_id);
  const items = daftar(
    await svc.entities.OrderItem.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 })
  );
  const semua = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const belum = items.filter(
    (it) => !semua.some((h) => h.order_item_id === it.id && h.status === "divalidasi")
  );
  if (!belum.length) throw new Error("Semua hasil order ini sudah divalidasi.");

  const target = semua.filter((h) => h.status === "diverifikasi");
  if (!target.length) throw new Error("Belum ada hasil yang diverifikasi untuk divalidasi.");

  const now = new Date().toISOString();
  for (const h of target) {
    await auditedWrite(base44, {
      tabel: "Result",
      aksi: "update",
      id: h.id,
      me,
      data: {
        status: "divalidasi",
        validator_email: me.email,
        waktu_validasi: now,
      },
    });
    const item = items.find((i) => i.id === h.order_item_id);
    if (item && item.status !== "divalidasi") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "divalidasi" },
      });
    }
  }
  const statusOrder = await selaraskanStatusOrder(base44, me, order);

  const laporan = daftar(
    await svc.entities.CriticalReport.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const dilapor = new Set(laporan.map((l) => l.result_id));
  const kritis = semua
    .filter((h) => h.is_kritis && (h.status === "divalidasi" || target.some((t) => t.id === h.id)))
    .filter((h) => !dilapor.has(h.id))
    .map((h) => ({
      result_id: h.id,
      test_nama: h.test_nama,
      nilai: teksHasil(h),
      flag: h.flag,
    }));

  return { jumlah: target.length, statusOrder, kritis };
}

/**
 * Validasi massal khusus untuk order dengan seluruh hasil terverifikasi normal
 * (0 kritis, 0 abnormal/kualitatif positif, 0 perubahan delta >50%).
 * Server tetap memeriksa ulang tiap order agar tidak pernah memvalidasi hasil abnormal/kritis.
 */
export async function validasiMassalNormal(base44, { order_ids = [] } = {}) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "validator")) {
    throw tolakAkses("Hanya validator yang dapat memvalidasi hasil.");
  }
  const svc = base44.asServiceRole;
  const sip = await cekSip(svc, me.email);
  if (!sip.ok) throw tolakAkses(`Validasi tidak dapat dilakukan: ${sip.alasan}`);

  const ids = [...new Set((order_ids || []).map((v) => String(v || "").trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Pilih minimal satu order normal untuk divalidasi.");

  const berhasil = [];
  const dilewati = [];
  let jumlahHasil = 0;

  // Proses per kelompok 25 order agar kueri OrderItem/Result tidak pernah terpotong batas limit.
  for (let i = 0; i < ids.length; i += 25) {
    const batch = ids.slice(i, i + 25);
    const [ordersRes, itemsRes, hasilRes] = await Promise.all([
      svc.entities.Order.filter({ id: { $in: batch }, is_deleted: { $ne: true } }, { limit: 100 }),
      svc.entities.OrderItem.filter(
        { order_id: { $in: batch }, is_deleted: { $ne: true } },
        { limit: 2000 }
      ),
      svc.entities.Result.filter(
        { order_id: { $in: batch }, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
        { limit: 2000 }
      ),
    ]);

    const daftarOrder = daftar(ordersRes);
    const petaOrder = new Map(daftarOrder.map((o) => [o.id, o]));
    const daftarItem = daftar(itemsRes);
    const daftarHasil = daftar(hasilRes);

    const prev = await hasilSebelumnya(
      svc,
      [...new Set(daftarOrder.map((o) => o.patient_id).filter(Boolean))],
      [...new Set(daftarHasil.map((h) => h.test_kode).filter(Boolean))],
      batch
    );

    for (const orderId of batch) {
      const order = petaOrder.get(orderId);
      if (!order || order.status === "batal") {
        dilewati.push({
          order_id: orderId,
          no_lab: order?.no_lab || orderId,
          nama_pasien: order?.nama_pasien || "",
          alasan: "Order tidak ditemukan atau dibatalkan.",
        });
        continue;
      }

      const items = daftarItem.filter((it) => it.order_id === orderId);
      const semua = daftarHasil.filter((h) => h.order_id === orderId);
      const target = semua.filter((h) => h.status === "diverifikasi");
      if (!target.length) {
        dilewati.push({
          order_id: orderId,
          no_lab: order.no_lab,
          nama_pasien: order.nama_pasien,
          alasan: "Tidak ada hasil berstatus diverifikasi.",
        });
        continue;
      }

      const ringkas = ringkasValidasiOrder(
        target.map((h) => ({
          hasil: h,
          sebelumnya: prev[`${order.patient_id}|${h.test_kode}`] || null,
        }))
      );
      if (!ringkas.semuaNormal) {
        const sebab = [
          ringkas.kritis.length ? `${ringkas.kritis.length} kritis` : "",
          ringkas.abnormal.length ? `${ringkas.abnormal.length} abnormal` : "",
          ringkas.delta.length ? `${ringkas.delta.length} delta >50%` : "",
        ]
          .filter(Boolean)
          .join(", ");
        dilewati.push({
          order_id: orderId,
          no_lab: order.no_lab,
          nama_pasien: order.nama_pasien,
          alasan: `Perlu tinjauan manual (${sebab}).`,
        });
        continue;
      }

      try {
        const now = new Date().toISOString();
        for (const h of target) {
          await auditedWrite(base44, {
            tabel: "Result",
            aksi: "update",
            id: h.id,
            me,
            data: {
              status: "divalidasi",
              validator_email: me.email,
              waktu_validasi: now,
            },
          });
          const item = items.find((it) => it.id === h.order_item_id);
          if (item && item.status !== "divalidasi") {
            await auditedWrite(base44, {
              tabel: "OrderItem",
              aksi: "update",
              id: item.id,
              me,
              data: { status: "divalidasi" },
            });
          }
        }
        const statusOrder = await selaraskanStatusOrder(base44, me, order);
        jumlahHasil += target.length;
        berhasil.push({
          order_id: order.id,
          no_lab: order.no_lab,
          jumlah: target.length,
          statusOrder,
        });
      } catch (err) {
        dilewati.push({
          order_id: order.id,
          no_lab: order.no_lab,
          nama_pasien: order.nama_pasien,
          alasan: err?.message || "Gagal memvalidasi order.",
        });
      }
    }
  }

  return {
    jumlah_order: berhasil.length,
    jumlah_hasil: jumlahHasil,
    berhasil,
    dilewati,
  };
}

/** Koreksi hasil tervalidasi: versi baru + catatan revisi, hasil lama menjadi "direvisi". */
export async function koreksiHasil(
  base44,
  { result_id, nilai_angka, nilai_teks, catatan, alasan }
) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "validator")) {
    throw tolakAkses("Hanya validator yang dapat mengoreksi hasil.");
  }
  if (!String(alasan || "").trim()) throw new Error("Alasan koreksi wajib diisi.");

  const svc = base44.asServiceRole;
  const lama = await svc.entities.Result.get(result_id);
  if (lama.status !== "divalidasi") {
    throw new Error("Hanya hasil yang sudah divalidasi yang dapat dikoreksi.");
  }

  const order = await svc.entities.Order.get(lama.order_id);
  const test = await satu(svc, "Test", { kode: lama.test_kode, is_deleted: { $ne: true } });
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const angka = angkaAtauNull(nilai_angka);
  const teks = String(nilai_teks || "").trim();
  if (kualitatif ? !teks : angka === null) throw new Error("Nilai hasil baru wajib diisi.");
  if (!kualitatif) cekLinier(test, angka, catatan, lama.test_nama);

  const usia = usiaHari(order.tgl_lahir);
  const rujukan = pilihRujukan(
    daftar(
      await svc.entities.ReferenceRange.filter(
        { test_kode: lama.test_kode, is_deleted: { $ne: true } },
        { limit: 200 }
      )
    ),
    { jk: order.jenis_kelamin, usiaHari: usia }
  );
  const kritis = pilihKritis(
    daftar(
      await svc.entities.CriticalValue.filter(
        { test_kode: lama.test_kode, is_deleted: { $ne: true } },
        { limit: 200 }
      )
    ),
    usia
  );

  const nilai = nilaiFinal({ test, rujukan, kritis, angka, teks });
  const now = new Date().toISOString();
  const versiBaru = (lama.versi || 1) + 1;

  const { id: baruId } = await auditedWrite(base44, {
    tabel: "Result",
    aksi: "create",
    me,
    data: {
      order_item_id: lama.order_item_id,
      order_id: lama.order_id,
      patient_id: order.patient_id,
      no_lab: lama.no_lab,
      test_kode: lama.test_kode,
      test_nama: lama.test_nama,
      bagian: lama.bagian || "",
      ...nilai,
      alat: lama.alat || "",
      lot_reagen: lama.lot_reagen || "",
      catatan: String(catatan || "").trim(),
      pemeriksa_email: me.email,
      pemeriksa_staff_id: me.petugas?.staff_id || "",
      pemeriksa_nama: me.petugas?.nama || "",
      waktu_hasil: now,
      status: "diperiksa",
      versi: versiBaru,
    },
  });

  await auditedWrite(base44, {
    tabel: "Result",
    aksi: "update",
    id: lama.id,
    me,
    data: { status: "direvisi" },
  });

  await auditedWrite(base44, {
    tabel: "ResultRevision",
    aksi: "create",
    me,
    data: {
      result_id: lama.id,
      result_baru_id: baruId,
      order_id: lama.order_id,
      no_lab: lama.no_lab,
      test_kode: lama.test_kode,
      test_nama: lama.test_nama,
      nilai_lama: teksHasil(lama),
      nilai_baru: teksHasil(nilai),
      flag_lama: lama.flag || "",
      flag_baru: nilai.flag,
      alasan: String(alasan).trim(),
      pelaku_email: me.email,
      waktu: now,
      versi_lama: lama.versi || 1,
      versi_baru: versiBaru,
    },
  });

  await auditedWrite(base44, {
    tabel: "OrderItem",
    aksi: "update",
    id: lama.order_item_id,
    me,
    data: { status: "diperiksa" },
  });
  await selaraskanStatusOrder(base44, me, order);

  return { id: baruId, versi: versiBaru };
}

/** Lapor hasil kritis — konfirmasi baca ulang wajib. */
export async function laporKritis(base44, data) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || ["analis", "validator"].includes(me?.lab_role))) {
    throw tolakAkses("Hanya analis atau validator yang dapat melaporkan hasil kritis.");
  }
  if (!data.read_back_ok) {
    throw new Error("Konfirmasi bahwa penerima sudah membaca ulang hasil wajib dicentang.");
  }
  const svc = base44.asServiceRole;
  const result = await svc.entities.Result.get(data.result_id);
  if (!result.is_kritis) throw new Error("Hasil ini tidak ditandai kritis.");
  if (result.status !== "divalidasi") {
    throw new Error("Hasil kritis dilaporkan setelah divalidasi.");
  }
  const sudah = daftar(
    await svc.entities.CriticalReport.filter(
      { result_id: result.id, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  if (sudah.length) throw new Error("Hasil kritis ini sudah dilaporkan.");

  const order = await svc.entities.Order.get(result.order_id);
  const now = new Date().toISOString();

  await auditedWrite(base44, {
    tabel: "CriticalReport",
    aksi: "create",
    me,
    data: {
      result_id: result.id,
      order_id: result.order_id,
      no_lab: result.no_lab,
      test_nama: result.test_nama,
      nilai: teksHasil(result),
      dilaporkan_oleh_email: me.email,
      penerima_nama: String(data.penerima_nama || "").trim(),
      penerima_jabatan: String(data.penerima_jabatan || "").trim(),
      media: data.media,
      waktu_lapor: now,
      read_back_ok: true,
      catatan: String(data.catatan || "").trim(),
    },
  });

  await selaraskanStatusOrder(base44, me, order);
  return { ok: true };
}

/** Daftar order yang menunggu validasi beserta seluruh hasilnya. */
export async function daftarValidasi(base44) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sip = await cekSip(svc, me?.email);

  const menunggu = daftar(
    await svc.entities.Result.filter(
      { status: "diverifikasi", is_deleted: { $ne: true } },
      { sort: "-waktu_hasil", limit: 500 }
    )
  );
  const orderIds = [...new Set(menunggu.map((h) => h.order_id).filter(Boolean))];
  if (!orderIds.length) return { sip, orders: [] };

  const [orders, items, semuaHasil, laporan] = await Promise.all([
    svc.entities.Order.filter({ id: { $in: orderIds }, is_deleted: { $ne: true } }, { limit: 200 }),
    svc.entities.OrderItem.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true } },
      { sort: "bagian", limit: 1000 }
    ),
    svc.entities.Result.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 1000 }
    ),
    svc.entities.CriticalReport.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true } },
      { limit: 500 }
    ),
  ]);

  const daftarOrder = daftar(orders);
  const daftarItem = daftar(items);
  const daftarHasil = daftar(semuaHasil);
  const konf = await konfigurasi(
    svc,
    daftarItem.map((i) => i.test_kode)
  );
  const prev = await hasilSebelumnya(
    svc,
    [...new Set(daftarOrder.map((o) => o.patient_id).filter(Boolean))],
    [...new Set(daftarItem.map((i) => i.test_kode))],
    orderIds
  );
  const petaLaporan = new Map(daftar(laporan).map((l) => [l.result_id, l]));

  const paket = daftarOrder
    .map((order) => {
      const usia = usiaHari(order.tgl_lahir);
      const milik = daftarItem.filter((i) => i.order_id === order.id);
      return {
        order,
        items: urutkanItemHasil(
          milik.map((it) => {
            const hasil = daftarHasil.find((h) => h.order_item_id === it.id) || null;
            return {
              ...rakitItem(order, it, hasil, konf, usia, prev),
              laporan: hasil ? petaLaporan.get(hasil.id) || null : null,
            };
          })
        ),
      };
    })
    .sort((a, b) => {
      const ca = a.order.prioritas === "cito" ? 0 : 1;
      const cb = b.order.prioritas === "cito" ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return String(a.order.tgl_permintaan || "").localeCompare(
        String(b.order.tgl_permintaan || "")
      );
    });

  return { sip, orders: paket };
}

// ——— Alarm hasil kritis (suara di komputer lab) ———

const PERAN_ALARM = ["admin", "analis", "validator"];
const TAHAP_KRITIS = ["diperiksa", "diverifikasi", "divalidasi"];

function perluAlarm(me) {
  if (!(me?.role === "admin" || PERAN_ALARM.includes(me?.lab_role))) {
    throw tolakAkses("Alarm hasil kritis hanya untuk analis, validator, dan admin.");
  }
}

/** Hasil kritis 3 hari terakhir yang belum dilaporkan (CriticalReport) — untuk alarm. */
export async function alarmKritis(base44) {
  const me = await base44.auth.me();
  perluAlarm(me);
  const svc = base44.asServiceRole;
  const sejak = new Date(Date.now() - 3 * 86400000).toISOString();
  const hasil = daftar(
    await svc.entities.Result.filter(
      {
        is_kritis: true,
        is_deleted: { $ne: true },
        status: { $in: TAHAP_KRITIS },
        created_date: { $gte: sejak },
      },
      { sort: "-created_date", limit: 100 }
    )
  );
  if (!hasil.length) return { items: [] };
  const lapor = daftar(
    await svc.entities.CriticalReport.filter(
      { result_id: { $in: hasil.map((h) => h.id) }, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const sudah = new Set(lapor.map((r) => r.result_id));
  return {
    items: hasil
      .filter((h) => !sudah.has(h.id))
      .map((h) => ({
        id: h.id,
        order_id: h.order_id,
        no_lab: h.no_lab || "",
        test_nama: h.test_nama || "",
        nilai: teksHasil(h),
        satuan: h.satuan || "",
        flag: h.flag || "",
        status: h.status,
        waktu: h.waktu_hasil || h.created_date,
        ditangani_nama: h.kritis_ditangani_nama || "",
        ditangani_waktu: h.kritis_ditangani_waktu || "",
      })),
  };
}

/** "Saya tangani": hentikan bunyi alarm 10 menit di semua komputer (laporan tetap wajib). */
export async function tanganiKritis(base44, { result_id }) {
  const me = await base44.auth.me();
  perluAlarm(me);
  wajibPetugas(me);
  const svc = base44.asServiceRole;
  const h = await svc.entities.Result.get(result_id).catch(() => null);
  if (!h?.is_kritis) throw new Error("Hasil kritis tidak ditemukan.");
  const isi = {
    kritis_ditangani_oleh: me.email,
    kritis_ditangani_nama: String(me.full_name || "").trim() || me.email,
    kritis_ditangani_waktu: new Date().toISOString(),
  };
  await svc.entities.Result.update(h.id, isi);
  await catatAudit(svc, {
    tabel: "Result",
    record_id: h.id,
    aksi: "tangani_kritis",
    data_baru: { no_lab: h.no_lab, test: h.test_nama, ...isi },
    user_email: me.email,
    petugas: me.petugas,
  });
  return { ok: true };
}
