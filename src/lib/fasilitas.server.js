// Fasilitas & SDM: alat, reagen, suhu ruang, dan pelatihan staf.
// Semua penulisan lewat auditedWrite (soft delete + jejak audit + waktu server).
import { auditedWrite } from "@/lib/lab.server";
import { hariIniJakarta } from "@/lib/format";
import { LOKASI_SUHU_AWAL } from "@/lib/suhu";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);

function teks(v, max = 200) {
  return String(v ?? "").trim().slice(0, max);
}

function tanggalAtauNull(v) {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function angkaAtauNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function pengguna(base44) {
  return base44.auth.me();
}

// ——— Alat / instrument ———

export async function simpanInstrument(base44, data) {
  const me = await pengguna(base44);
  if (!teks(data.nama_alat)) throw new Error("Nama alat wajib diisi");
  if (!["aktif", "rusak", "kalibrasi", "tidak_dipakai"].includes(data.status)) {
    throw new Error("Status alat tidak valid");
  }
  const payload = {
    nama_alat: teks(data.nama_alat, 160),
    merek: teks(data.merek, 120),
    tipe: teks(data.tipe, 120),
    no_seri: teks(data.no_seri, 120),
    perusahaan_vendor: teks(data.perusahaan_vendor, 160),
    kontak_vendor_teknisi: teks(data.kontak_vendor_teknisi, 160),
    lokasi: teks(data.lokasi, 160),
    bagian: teks(data.bagian, 80),
    tgl_diterima: tanggalAtauNull(data.tgl_diterima),
    tgl_mulai_pakai: tanggalAtauNull(data.tgl_mulai_pakai),
    tgl_berhenti: tanggalAtauNull(data.tgl_berhenti),
    status: data.status,
    penanggung_jawab_email: teks(data.penanggung_jawab_email, 160),
    foto: teks(data.foto, 400),
    foto_nama: teks(data.foto_nama, 160),
  };
  return auditedWrite(base44, {
    tabel: "Instrument",
    aksi: data.id ? "update" : "create",
    id: data.id,
    data: payload,
    me,
  });
}

export async function simpanInstrumentLog(base44, data) {
  const me = await pengguna(base44);
  const svc = base44.asServiceRole;
  const jenis = [
    "uji_fungsi_harian",
    "pemeliharaan_harian",
    "pemeliharaan_berkala",
    "kalibrasi",
    "perbaikan",
    "validasi",
    "penarikan_vendor",
  ];
  if (!jenis.includes(data.jenis)) throw new Error("Jenis kegiatan tidak valid");
  const alat = await svc.entities.Instrument.get(data.instrument_id).catch(() => null);
  if (!alat) throw new Error("Alat tidak ditemukan");
  if (!teks(data.uraian) && data.jenis !== "uji_fungsi_harian") {
    throw new Error("Uraian kegiatan wajib diisi");
  }
  const payload = {
    instrument_id: alat.id,
    nama_alat: alat.nama_alat,
    jenis: data.jenis,
    tanggal: tanggalAtauNull(data.tanggal) || hariIniJakarta(),
    uraian: teks(data.uraian, 600),
    hasil: data.hasil === "tidak_baik" ? "tidak_baik" : "baik",
    petugas_email: me?.email || "",
    pihak_luar: teks(data.pihak_luar, 160),
    pihak_luar_kontak: teks(data.pihak_luar_kontak, 160),
    sertifikat: teks(data.sertifikat, 400),
    sertifikat_nama: teks(data.sertifikat_nama, 160),
    jadwal_berikutnya: tanggalAtauNull(data.jadwal_berikutnya),
  };
  return auditedWrite(base44, {
    tabel: "InstrumentLog",
    aksi: data.id ? "update" : "create",
    id: data.id,
    data: payload,
    me,
  });
}

/** Ceklis uji fungsi harian untuk banyak alat sekaligus. */
export async function simpanUjiFungsi(base44, { tanggal, baris }) {
  const me = await pengguna(base44);
  const tgl = tanggalAtauNull(tanggal) || hariIniJakarta();
  const alat = daftar(
    await base44.asServiceRole.entities.Instrument.filter(
      { is_deleted: { $ne: true } },
      { limit: 500 }
    )
  );
  const peta = new Map(alat.map((a) => [a.id, a]));

  let dibuat = 0;
  for (const b of baris || []) {
    const a = peta.get(b.instrument_id);
    if (!a) continue;
    const hasil = b.hasil === "tidak_baik" ? "tidak_baik" : "baik";
    await auditedWrite(base44, {
      tabel: "InstrumentLog",
      aksi: "create",
      data: {
        instrument_id: a.id,
        nama_alat: a.nama_alat,
        jenis: "uji_fungsi_harian",
        tanggal: tgl,
        uraian: teks(b.uraian, 600) || "Uji fungsi harian",
        hasil,
        petugas_email: me?.email || "",
        jadwal_berikutnya: tanggalAtauNull(b.jadwal_berikutnya),
      },
      me,
    });
    dibuat += 1;
  }
  if (!dibuat) throw new Error("Tidak ada alat yang dipilih");
  return { dibuat, tanggal: tgl };
}

// ——— Reagen & bahan ———

const JENIS_REAGEN = ["reagen", "kontrol", "kalibrator", "kit", "larutan"];

export async function simpanReagen(base44, data) {
  const me = await pengguna(base44);
  if (!teks(data.nama)) throw new Error("Nama bahan wajib diisi");
  if (!JENIS_REAGEN.includes(data.jenis)) throw new Error("Jenis bahan tidak valid");
  if (!teks(data.no_lot)) throw new Error("Nomor lot wajib diisi");
  const kode = Array.isArray(data.test_kode)
    ? [...new Set(data.test_kode.map((k) => teks(k, 40)).filter(Boolean))]
    : [];
  const payload = {
    nama: teks(data.nama, 160),
    jenis: data.jenis,
    test_kode: kode,
    produsen: teks(data.produsen, 160),
    no_lot: teks(data.no_lot, 80),
    kadar: teks(data.kadar, 120),
    syarat_simpan: teks(data.syarat_simpan, 200),
    peringatan: teks(data.peringatan, 200),
    tgl_terima: tanggalAtauNull(data.tgl_terima),
    tgl_kedaluwarsa: tanggalAtauNull(data.tgl_kedaluwarsa),
    stok: angkaAtauNull(data.stok),
    satuan_stok: teks(data.satuan_stok, 40),
    verifikasi_lot: ["belum", "lulus", "gagal"].includes(data.verifikasi_lot)
      ? data.verifikasi_lot
      : "belum",
    catatan_verifikasi: teks(data.catatan_verifikasi, 500),
    status: ["tersedia", "habis", "kedaluwarsa"].includes(data.status)
      ? data.status
      : "tersedia",
  };
  return auditedWrite(base44, {
    tabel: "Reagent",
    aksi: data.id ? "update" : "create",
    id: data.id,
    data: payload,
    me,
  });
}

/** Tombol "Buka": catat tanggal buka dan petugas. */
export async function bukaReagen(base44, { id }) {
  const me = await pengguna(base44);
  const svc = base44.asServiceRole;
  const rec = await svc.entities.Reagent.get(id).catch(() => null);
  if (!rec) throw new Error("Bahan tidak ditemukan");
  if (rec.tgl_buka) throw new Error("Bahan ini sudah pernah dibuka");
  return auditedWrite(base44, {
    tabel: "Reagent",
    aksi: "update",
    id,
    data: { tgl_buka: hariIniJakarta(), tgl_buka_oleh: me?.email || "" },
    me,
  });
}

/** Lot reagen yang boleh dipakai pada input hasil (tersedia, lulus, belum kedaluwarsa). */
export async function pilihanReagen(base44) {
  const svc = base44.asServiceRole;
  const rows = daftar(
    await svc.entities.Reagent.filter(
      { is_deleted: { $ne: true }, status: "tersedia", verifikasi_lot: "lulus" },
      { sort: "nama", limit: 500 }
    )
  );
  const hariIni = hariIniJakarta();
  return rows
    .filter((r) => !r.tgl_kedaluwarsa || String(r.tgl_kedaluwarsa).slice(0, 10) >= hariIni)
    .map((r) => ({
      id: r.id,
      nama: r.nama,
      no_lot: r.no_lot,
      test_kode: Array.isArray(r.test_kode) ? r.test_kode : [],
    }));
}

// ——— Suhu & kelembaban ruang ———

function batasLokasi(list, nama) {
  return (Array.isArray(list) ? list : []).find((l) => teks(l.nama) === teks(nama)) || null;
}

export async function simpanSuhu(base44, { baris }) {
  const me = await pengguna(base44);
  const svc = base44.asServiceRole;
  const set = daftar(
    await svc.entities.Setting.filter({ kunci: "laboratorium" }, { limit: 1 })
  )[0];
  // Bila Pengaturan belum diisi, pakai batas bawaan (dapat diubah di halaman Pengaturan).
  const lokasi =
    Array.isArray(set?.lokasi_suhu) && set.lokasi_suhu.length
      ? set.lokasi_suhu
      : LOKASI_SUHU_AWAL;

  const waktu = new Date().toISOString();
  const tanggal = hariIniJakarta();
  let dibuat = 0;

  for (const b of baris || []) {
    const konf = batasLokasi(lokasi, b.lokasi);
    if (!konf) throw new Error(`Lokasi "${b.lokasi}" belum diatur di Pengaturan`);
    const suhu = angkaAtauNull(b.suhu);
    if (suhu === null) throw new Error(`Suhu ${konf.nama} wajib diisi`);
    const kelembaban = angkaAtauNull(b.kelembaban);

    const min = angkaAtauNull(konf.suhu_min);
    const max = angkaAtauNull(konf.suhu_max);
    const kelMin = angkaAtauNull(konf.kelembaban_min);
    const kelMax = angkaAtauNull(konf.kelembaban_max);

    let luar = false;
    if (min !== null && suhu < min) luar = true;
    if (max !== null && suhu > max) luar = true;
    if (kelembaban !== null && kelMin !== null && kelembaban < kelMin) luar = true;
    if (kelembaban !== null && kelMax !== null && kelembaban > kelMax) luar = true;

    const tindakan = teks(b.tindakan, 600);
    if (luar && !tindakan) {
      throw new Error(`Tindakan wajib diisi untuk ${konf.nama} (di luar batas)`);
    }

    await auditedWrite(base44, {
      tabel: "TemperatureLog",
      aksi: "create",
      data: {
        lokasi: teks(konf.nama, 160),
        suhu,
        kelembaban,
        batas_suhu_min: min,
        batas_suhu_max: max,
        batas_kelembaban_min: kelMin,
        batas_kelembaban_max: kelMax,
        waktu,
        tanggal,
        petugas_email: me?.email || "",
        di_luar_batas: luar,
        tindakan,
      },
      me,
    });
    dibuat += 1;
  }

  if (!dibuat) throw new Error("Tidak ada suhu yang diisi");
  return { dibuat, tanggal };
}

// ——— Pelatihan & pengembangan staf ———

const JENIS_TRAINING = [
  "orientasi",
  "pelatihan_internal",
  "pelatihan_eksternal",
  "seminar",
  "pkb",
];

export async function simpanTraining(base44, data) {
  const me = await pengguna(base44);
  if (!JENIS_TRAINING.includes(data.jenis)) throw new Error("Jenis kegiatan tidak valid");
  if (!teks(data.judul)) throw new Error("Judul kegiatan wajib diisi");
  const svc = base44.asServiceRole;
  const staff = data.staff_id
    ? await svc.entities.Staff.get(data.staff_id).catch(() => null)
    : null;
  if (!staff) throw new Error("Staff tidak ditemukan");
  const payload = {
    staff_id: staff.id,
    nama_staf: staff.nama || "",
    jenis: data.jenis,
    judul: teks(data.judul, 200),
    penyelenggara: teks(data.penyelenggara, 160),
    tanggal_mulai: tanggalAtauNull(data.tanggal_mulai) || hariIniJakarta(),
    tanggal_selesai: tanggalAtauNull(data.tanggal_selesai),
    jumlah_jam: angkaAtauNull(data.jumlah_jam),
    sertifikat: teks(data.sertifikat, 400),
    sertifikat_nama: teks(data.sertifikat_nama, 160),
    catatan: teks(data.catatan, 500),
  };
  return auditedWrite(base44, {
    tabel: "Training",
    aksi: data.id ? "update" : "create",
    id: data.id,
    data: payload,
    me,
  });
}