// Operasi spesimen: pembuatan otomatis, sampling (otomatis diterima untuk Worklist),
// ambil ulang, dan penyimpanan. Semua penulisan lewat auditedWrite.
import { auditedWrite } from "@/lib/lab.server";
import { rencanaSpesimen, statusOrderDariSpesimen } from "@/lib/spesimen";
import { LOKASI_DEFAULT } from "@/lib/quicktext";
import { persetujuanWajib } from "@/lib/persetujuan";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

async function spesimenOrder(svc, order_id) {
  return daftar(
    await svc.entities.Specimen.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "created_date", limit: 200 }
    )
  );
}

/** Selaraskan status order dengan kondisi spesimen terbaru. */
async function selaraskanOrder(base44, me, order_id) {
  const svc = base44.asServiceRole;
  const status = statusOrderDariSpesimen(await spesimenOrder(svc, order_id));
  if (!status) return null;
  const order = await svc.entities.Order.get(order_id);
  if (order.status === status) return status;
  // Order yang sudah berisi hasil (mis. pemeriksaan langsung tanpa spesimen sudah diisi)
  // tidak diturunkan kembali ke "diterima" saat spesimen lain menyusul diambil.
  if (status === "diterima" && ["diperiksa", "selesai", "diserahkan"].includes(order.status)) {
    return order.status;
  }
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order_id,
    me,
    data: { status },
    alur_spesimen: true,
  });
  return status;
}

function dataTerimaOtomatis(me, waktu) {
  return {
    status: "diterima",
    waktu_terima: waktu,
    penerima_email: me.email,
    kondisi: "baik",
    catatan_kondisi: "",
    terima_otomatis: true,
  };
}

async function ambilSpesimen(svc, id) {
  const sp = await svc.entities.Specimen.get(id).catch(() => null);
  if (!sp) throw Object.assign(new Error("Spesimen tidak ditemukan"), { status: 404 });
  return sp;
}

/** Buat satu spesimen per jenis spesimen saat order disimpan. */
export async function buatSpesimenOrder(base44, { me, order, items, sampel_luar }) {
  const rencana = rencanaSpesimen(order.no_lab, items);
  for (const r of rencana) {
    await auditedWrite(base44, {
      tabel: "Specimen",
      aksi: "create",
      me,
      data: {
        order_id: order.id,
        no_lab: order.no_lab,
        barcode: r.barcode,
        jenis_spesimen: r.jenis_spesimen,
        volume: r.volume || "",
        lokasi_ambil: order.lokasi_pengambilan || LOKASI_DEFAULT,
        // Sampel diambil di faskes perujuk: waktu & pengambil dicatat sejak order dibuat.
        waktu_ambil: sampel_luar?.waktu_ambil || "",
        pengambil_nama: sampel_luar?.pengambil_nama || "",
        status: "menunggu_sampling",
      },
    });
  }
  return rencana;
}

/**
 * Simpan sampling: minimal 2 identitas dicocokkan, status per tabung (terambil / gagal /
 * ditunda + alasan), status puasa; waktu & petugas diisi server.
 * Tabung yang terambil langsung berstatus diterima agar segera masuk ke Worklist.
 */
export async function simpanSampling(
  base44,
  { order_id, identitas_dicek, lokasi_ambil, volume, tabung = {}, puasa = {}, menit_lalu = 0 }
) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);

  // Order tanpa identitas peminta atau keterangan klinis belum boleh dilanjutkan.
  if (!String(order.pengirim_nama || "").trim()) {
    throw new Error(
      "Identitas peminta (nama dokter/pengirim) belum diisi — lengkapi lewat konsultasi dokter."
    );
  }
  if (!String(order.diagnosis_klinis || "").trim()) {
    throw new Error("Keterangan klinis/diagnosis belum diisi — lengkapi lewat konsultasi dokter.");
  }
  if (order.pengantar_klarifikasi && !String(order.klarifikasi_hasil || "").trim()) {
    throw new Error(
      "Pengantar masih perlu klarifikasi — isi hasil klarifikasi pada detail order sebelum sampling."
    );
  }

  const semua = await spesimenOrder(svc, order_id);
  const tunggu = semua.filter((s) => s.status === "menunggu_sampling");
  if (!tunggu.length) {
    throw new Error("Tidak ada spesimen yang menunggu sampling pada order ini.");
  }

  const identitas = [...new Set(identitas_dicek || [])];
  if (identitas.length < 2) throw new Error("Cocokkan minimal 2 identitas pasien.");

  // Informed consent: wajib untuk tindakan invasif; penolakan pasien menghentikan sampling.
  const persetujuan = daftar(
    await svc.entities.Consent.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-created_date", limit: 1 }
    )
  )[0];
  if (persetujuan?.status === "menolak") {
    throw new Error("Pasien menolak tindakan — sampling tidak dapat disimpan.");
  }
  if (!persetujuan && persetujuanWajib(tunggu)) {
    throw new Error("Persetujuan tindakan belum ditandatangani pasien/wali.");
  }

  // Tabung tanpa status dianggap terambil (kompatibel dengan klien lama).
  const statusOf = (sp) => tabung?.[sp.id]?.status || "terambil";
  for (const sp of tunggu) {
    const t = tabung?.[sp.id];
    if (t && t.status !== "terambil" && String(t.alasan || "").trim().length < 3) {
      throw new Error(`Isi alasan untuk tabung ${sp.barcode} yang ${t.status}.`);
    }
  }
  const diambil = tunggu.filter((sp) => statusOf(sp) === "terambil");

  const now = new Date().toISOString();
  // Input setelah pasien selesai: jam ambil boleh dimundurkan maks. 60 menit.
  const mundur = Math.min(60, Math.max(0, Math.round(Number(menit_lalu) || 0)));
  const waktuAmbil = new Date(Date.now() - mundur * 60000).toISOString();
  const namaPetugas = String(me.full_name || "").trim() || me.email;
  const puasaStatus = puasa?.status === "ya" || puasa?.status === "tidak" ? puasa.status : "";
  const puasaJam =
    puasaStatus === "ya" && Number.isFinite(Number(puasa?.jam)) ? Number(puasa.jam) : null;

  for (const sp of tunggu) {
    const st = statusOf(sp);
    if (st !== "terambil") {
      // Gagal / ditunda: tetap menunggu sampling, kendala dicatat untuk percobaan berikutnya.
      await auditedWrite(base44, {
        tabel: "Specimen",
        aksi: "update",
        id: sp.id,
        me,
        data: {
          sampling_kendala: st,
          sampling_kendala_alasan: String(tabung[sp.id].alasan || "").trim(),
          sampling_kendala_waktu: now,
          sampling_kendala_oleh: namaPetugas,
        },
      });
      continue;
    }
    await auditedWrite(base44, {
      tabel: "Specimen",
      aksi: "update",
      id: sp.id,
      me,
      data: {
        // Waktu pengambilan di faskes perujuk (sampel kiriman) tidak ditimpa.
        waktu_ambil: sp.waktu_ambil || waktuAmbil,
        pengambil_email: me.email,
        pengambil_nama: sp.pengambil_nama || namaPetugas,
        lokasi_ambil: String(lokasi_ambil || order.lokasi_pengambilan || ""),
        volume: String(volume?.[sp.id] ?? sp.volume ?? ""),
        identitas_dicek: identitas,
        sampling_kendala: "",
        sampling_kendala_alasan: "",
        puasa: puasaStatus,
        lama_puasa_jam: puasaJam,
        ...dataTerimaOtomatis(me, now),
      },
    });
  }

  if (diambil.length && ["terdaftar", "perlu_sampel_ulang"].includes(order.status)) {
    await auditedWrite(base44, {
      tabel: "Order",
      aksi: "update",
      id: order_id,
      me,
      data: { status: "sampling" },
      alur_spesimen: true,
    });
  }
  // Order langsung berstatus "diterima" bila seluruh tabungnya sudah terambil.
  if (diambil.length) await selaraskanOrder(base44, me, order_id);

  return {
    jumlah: diambil.length,
    kendala: tunggu.length - diambil.length,
  };
}

/** Ambil ulang: spesimen baru untuk order yang sama, riwayat lama tetap tersimpan. */
export async function ambilUlangSpesimen(base44, { id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  if (sp.status !== "ditolak") {
    throw new Error("Ambil ulang hanya untuk spesimen yang ditolak.");
  }

  const semua = await spesimenOrder(svc, sp.order_id);
  const dasar = String(sp.barcode || "").replace(/-R\d+$/, "");
  const urut = semua.filter((s) => String(s.barcode || "").startsWith(dasar)).length + 1;
  const barcode = `${dasar}-R${urut}`;

  const { id: baru } = await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "create",
    me,
    data: {
      order_id: sp.order_id,
      no_lab: sp.no_lab,
      barcode,
      jenis_spesimen: sp.jenis_spesimen,
      volume: sp.volume || "",
      lokasi_ambil: sp.lokasi_ambil || "",
      status: "menunggu_sampling",
    },
  });

  return { id: baru, barcode };
}

/** Lokasi simpan & rencana buang setelah spesimen selesai diperiksa. */
export async function simpanPenyimpanan(base44, { id, lokasi_simpan, rencana_buang }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  if (!["diterima", "sudah_diambil"].includes(sp.status)) {
    throw new Error("Penyimpanan diisi untuk spesimen yang sudah diambil.");
  }

  await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "update",
    id,
    me,
    data: { lokasi_simpan, rencana_buang },
  });
  return { ok: true };
}

