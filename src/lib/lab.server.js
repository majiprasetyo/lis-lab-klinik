import { denganKunci, nomorLab, nomorRm } from "@/lib/nomor.server";
import { bolehSelesaikan } from "@/lib/selesai.server";
import { rapikanAlamat } from "@/lib/jalan";
import { rapikanNama } from "@/lib/pasien";
import { rapikanWilayah } from "@/lib/wilayah";

// Penulisan data master/transaksi dengan jejak audit.
// Setiap create/update/hapus (soft delete) menulis satu baris AuditLog.
const IZIN_TULIS = {
  Patient: ["admin", "pendaftaran"],
  Order: ["admin", "pendaftaran", "dokter", "kasir"],
  OrderItem: ["admin", "pendaftaran", "analis", "validator", "dokter"],
  Consent: ["admin", "pendaftaran", "analis"],
  Specimen: ["admin", "pendaftaran", "analis"],
  Result: ["admin", "analis", "validator"],
  ResultRevision: ["admin", "validator"],
  CriticalReport: ["admin", "analis", "validator"],
  Staff: ["admin", "mutu"],
  Test: ["admin", "mutu"],
  Paket: ["admin", "mutu"],
  ReferenceRange: ["admin", "mutu"],
  CriticalValue: ["admin", "mutu"],
  RejectionReason: ["admin", "mutu"],
  QuickText: ["admin"],
  QuickTextField: ["admin"],
  Setting: ["admin", "mutu"],
  PrintLog: ["admin", "pendaftaran", "analis", "validator", "mutu", "pimpinan"],
  Kolektif: ["admin", "pendaftaran"],
  SuratKeterangan: ["admin", "pendaftaran", "validator", "pimpinan", "dokter"],
  Handover: ["admin", "pendaftaran"],
  QcMaterial: ["admin", "analis", "mutu"],
  QcRun: ["admin", "analis", "mutu"],
  QcQualitativeRun: ["admin", "analis", "mutu"],
  CorrectiveAction: ["admin", "analis", "mutu"],
  EqaCycle: ["admin", "analis", "mutu"],
  ComparisonStudy: ["admin", "analis", "mutu"],
  MethodVerification: ["admin", "analis", "mutu"],
  Instrument: ["admin", "analis", "mutu"],
  InstrumentLog: ["admin", "analis", "mutu"],
  Reagent: ["admin", "analis", "mutu"],
  TemperatureLog: ["admin", "analis", "mutu"],
  Training: ["admin", "analis", "mutu"],
  QualityIndicator: ["admin", "mutu"],
  IndicatorValue: ["admin", "mutu"],
  Incident: ["admin", "pendaftaran", "analis", "validator", "mutu", "pimpinan"],
  Risk: ["admin", "mutu"],
  Complaint: ["admin", "mutu"],
  SkmResponse: ["admin", "mutu"],
  ControlledDocument: ["admin", "mutu"],
  DocumentAcknowledgement: ["admin", "pendaftaran", "analis", "validator", "mutu", "pimpinan"],
  ManagementReview: ["admin", "mutu", "pimpinan"],
  SatusehatLog: ["admin"],
  SatusehatSubmission: ["admin"],
  WhatsappLog: ["admin", "pendaftaran", "validator", "mutu"],
  Payment: ["admin", "kasir"],
  AlasanPembebasan: ["admin"],
  Instansi: ["admin"],
  TagihanInstansi: ["admin", "kasir"],
  SetoranHarian: ["admin", "kasir"],
  KontakFaskes: ["admin", "pendaftaran"],
};

const WAJIB_DASAR = new Set(["ReferenceRange", "CriticalValue"]);

const TERLARANG = [
  "id",
  "created_by_id",
  "created_date",
  "updated_date",
  "is_deleted",
  "deleted_at",
  "deleted_by",
];

export function bersihkan(data) {
  const out = { ...(data || {}) };
  TERLARANG.forEach((k) => delete out[k]);
  return out;
}

// Huruf besar/kecil data pasien diseragamkan di server, termasuk jalur lain
// (salin dari keluarga, impor) — nama kapital, alamat huruf awal kapital.
export function rapikanPasien(data = {}) {
  const out = { ...data };
  if (typeof out.nama === "string") out.nama = rapikanNama(out.nama).trim();
  ["alamat", "alamat_jalan", "domisili_alamat", "domisili_alamat_jalan"].forEach((k) => {
    if (typeof out[k] === "string") out[k] = rapikanAlamat(out[k]);
  });
  [
    "provinsi",
    "kabupaten",
    "kecamatan",
    "desa",
    "domisili_provinsi",
    "domisili_kabupaten",
    "domisili_kecamatan",
    "domisili_desa",
  ].forEach((k) => {
    if (typeof out[k] === "string") out[k] = rapikanWilayah(out[k]);
  });
  return out;
}

// Rekaman besar (mis. SatusehatSubmission dengan ratusan ID) tidak boleh melebihi
// batas ukuran field AuditLog — dipotong agar jejak audit tetap tercatat.
const BATAS_AUDIT = 18000;

function potongAudit(nilai) {
  if (!nilai) return null;
  const teks = typeof nilai === "string" ? nilai : JSON.stringify(nilai);
  if (teks.length <= BATAS_AUDIT) return teks;
  return `${teks.slice(0, BATAS_AUDIT)}…[dipotong ${teks.length - BATAS_AUDIT} karakter]`;
}

export async function catatAudit(
  svc,
  { tabel, record_id, aksi, data_lama, data_baru, user_email, petugas }
) {
  await svc.entities.AuditLog.create({
    petugas_nama: petugas?.nama || "",
    petugas_staff_id: petugas?.staff_id || "",
    tabel,
    record_id: record_id || null,
    aksi,
    data_lama: potongAudit(data_lama),
    data_baru: potongAudit(data_baru),
    user_email: user_email || "",
    waktu: new Date().toISOString(),
  });
}

/**
 * Akun bersama (satu akun per komputer): setiap penulisan wajib menyebut petugas aktif
 * yang sudah memasukkan PIN, agar jejak audit menunjuk orang, bukan komputer.
 */
export function wajibPetugas(me) {
  if (me?.akun_bersama && !me?.petugas) {
    throw Object.assign(
      new Error("Pilih petugas aktif dulu (klik nama petugas di atas layar, lalu masukkan PIN)."),
      { status: 428, code: "PETUGAS_WAJIB" }
    );
  }
}

export function bolehTulis(user, tabel) {
  const izin = IZIN_TULIS[tabel];
  if (!izin) return false;
  return user?.role === "admin" || izin.includes(user?.lab_role);
}

// Status order yang berubah karena alur spesimen (sampling/penerimaan) boleh
// ditulis oleh petugas yang menangani spesimen.
const IZIN_ALUR_SPESIMEN = ["admin", "pendaftaran", "analis", "validator"];
// Perubahan status order/pembayaran pada alur kasir (mis. persetujuan pembatalan).
const IZIN_ALUR_KASIR = ["admin", "kasir", "pimpinan"];

export async function auditedWrite(
  base44,
  { tabel, aksi, id, data, dasar_perubahan, me: pengguna, alur_spesimen, alur_kasir, alur_sks }
) {
  if (!IZIN_TULIS[tabel]) throw new Error("Tabel tidak dikenal");
  if (!["create", "update", "delete"].includes(aksi)) throw new Error("Aksi tidak dikenal");

  const me = pengguna || (await base44.auth.me());
  const boleh =
    tabel === "Order" && alur_spesimen
      ? me?.role === "admin" || IZIN_ALUR_SPESIMEN.includes(me?.lab_role)
      : alur_kasir && ["Order", "Payment"].includes(tabel)
        ? me?.role === "admin" || IZIN_ALUR_KASIR.includes(me?.lab_role)
        : alur_sks && ["Test", "Paket"].includes(tabel)
          ? // Pengaturan surat sehat: dokter boleh, pembatasan isian ada di surat-sehat.server.js.
            me?.role === "admin" || ["admin", "mutu", "dokter"].includes(me?.lab_role)
          : bolehTulis(me, tabel);
  if (!boleh) {
    throw Object.assign(new Error("Anda tidak berwenang mengubah data ini"), {
      status: 403,
    });
  }
  wajibPetugas(me);

  const svc = base44.asServiceRole;
  const now = new Date().toISOString();
  let bersih = bersihkan(data);
  if (tabel === "Patient" && aksi !== "delete") bersih = rapikanPasien(bersih);

  // NIK pasien wajib unik di antara pasien aktif (termasuk saat mengubah data).
  if (tabel === "Patient" && aksi !== "delete" && String(bersih.nik || "").trim()) {
    const nik = String(bersih.nik).replace(/\D/g, "");
    if (nik.length === 16) {
      const hasil = await svc.entities.Patient.filter(
        { nik, is_deleted: { $ne: true } },
        { limit: 5 }
      );
      const lain = (Array.isArray(hasil) ? hasil : hasil?.items || []).filter((p) => p.id !== id);
      if (lain.length) {
        throw Object.assign(
          new Error(
            `NIK ${nik} sudah terdaftar atas nama ${lain[0].nama || "pasien lain"} (${lain[0].no_rm || "tanpa nomor RM"}). Gunakan data pasien yang sudah ada.`
          ),
          { status: 400 }
        );
      }
    }
  }

  // Order hanya boleh selesai bila semua hasil divalidasi & semua kritis dilaporkan.
  if (aksi === "update" && tabel === "Order" && id && bersih.status === "selesai") {
    const cek = await bolehSelesaikan(svc, id);
    if (!cek.ok) {
      throw new Error(`Order belum dapat ditandai selesai: ${cek.alasan}`);
    }
  }

  // Status "diserahkan" hanya boleh lewat form Serahkan Hasil (ada catatan Handover).
  if (aksi === "update" && tabel === "Order" && id && bersih.status === "diserahkan") {
    const cari = await svc.entities.Handover.filter(
      { order_id: id, is_deleted: { $ne: true } },
      { limit: 1 }
    );
    const ada = Array.isArray(cari) ? cari : cari?.items || [];
    if (!ada.length) {
      throw new Error("Status diserahkan hanya dapat diatur melalui form Serahkan Hasil.");
    }
  }

  if (WAJIB_DASAR.has(tabel) && aksi !== "delete") {
    if (!String(dasar_perubahan || "").trim()) {
      throw new Error("Dasar perubahan (nomor SK) wajib diisi untuk nilai rujukan/nilai kritis.");
    }
    bersih.dasar_perubahan = String(dasar_perubahan).trim();
  }

  let lama = null;
  let record = null;

  if (aksi === "create") {
    if (tabel === "Patient" && !bersih.no_rm) {
      record = await denganKunci("Patient:no_rm", async () => {
        bersih.no_rm = await nomorRm(svc);
        return svc.entities[tabel].create({ ...bersih, is_deleted: false });
      });
    } else if (tabel === "Order" && !bersih.no_lab) {
      record = await denganKunci("Order:no_lab", async () => {
        bersih.no_lab = await nomorLab(svc);
        return svc.entities[tabel].create({ ...bersih, is_deleted: false });
      });
    } else {
      record = await svc.entities[tabel].create({
        ...bersih,
        is_deleted: false,
      });
    }
  } else if (aksi === "update") {
    if (!id) throw new Error("ID record wajib diisi");
    lama = await svc.entities[tabel].get(id);

    // Order tidak boleh masuk tahap sampling tanpa identitas peminta & keterangan klinis.
    if (
      tabel === "Order" &&
      bersih.status === "sampling" &&
      (!String(lama?.pengirim_nama || "").trim() || !String(lama?.diagnosis_klinis || "").trim())
    ) {
      throw new Error(
        "Order belum dapat masuk sampling: identitas peminta (nama dokter/pengirim) dan keterangan klinis wajib diisi."
      );
    }

    // Pengantar yang perlu klarifikasi ditahan sampai hasil klarifikasi diisi.
    if (
      tabel === "Order" &&
      bersih.status === "sampling" &&
      lama?.pengantar_klarifikasi &&
      !String(lama?.klarifikasi_hasil || "").trim()
    ) {
      throw new Error(
        "Pengantar masih perlu klarifikasi — isi hasil klarifikasi pada detail order sebelum sampling."
      );
    }

    // Order tidak boleh masuk sampling sebelum tagihan dibayar/dibebaskan/ditagihkan.
    if (tabel === "Order" && bersih.status === "sampling") {
      const tagihan = await svc.entities.Payment.filter(
        {
          order_id: id,
          status: { $in: ["lunas", "dibebaskan", "ditagihkan"] },
          is_deleted: { $ne: true },
        },
        { limit: 1 }
      );
      const ada = Array.isArray(tagihan) ? tagihan : tagihan?.items || [];
      if (!ada.length) {
        throw new Error(
          "Order belum dapat masuk sampling: pembayaran belum lunas, dibebaskan, atau ditagihkan ke instansi."
        );
      }
    }

    record = await svc.entities[tabel].update(id, bersih);
  } else {
    if (!id) throw new Error("ID record wajib diisi");
    lama = await svc.entities[tabel].get(id);
    record = await svc.entities[tabel].update(id, {
      is_deleted: true,
      deleted_at: now,
      deleted_by: me.email,
    });
  }

  await catatAudit(svc, {
    tabel,
    record_id: record?.id || id,
    aksi,
    data_lama: lama,
    data_baru: aksi === "delete" ? null : bersih,
    user_email: me.email,
    petugas: me.petugas,
  });

  return { id: record?.id || id, record };
}

/**
 * Buat banyak baris sekaligus dalam satu transaksi DB + satu catatan AuditLog ringkas.
 * Menghindari N+1 transaksi saat membuat OrderItem / Specimen dalam satu order.
 */
export async function auditedBulkCreate(base44, { tabel, items = [], me: pengguna }) {
  if (!IZIN_TULIS[tabel]) throw new Error("Tabel tidak dikenal");
  if (!Array.isArray(items) || !items.length) return [];

  const me = pengguna || (await base44.auth.me());
  if (!bolehTulis(me, tabel)) {
    throw Object.assign(new Error("Anda tidak berwenang mengubah data ini"), {
      status: 403,
    });
  }
  wajibPetugas(me);

  const svc = base44.asServiceRole;
  const siap = items.map((item) => ({ ...bersihkan(item), is_deleted: false }));
  const dibuat = await svc.entities[tabel].bulkCreate(siap);

  await catatAudit(svc, {
    tabel,
    record_id: dibuat[0]?.id || null,
    aksi: "create",
    data_lama: null,
    data_baru: {
      jumlah: dibuat.length,
      ids: dibuat.map((r) => r.id),
      items: siap,
    },
    user_email: me.email,
    petugas: me.petugas,
  });

  return dibuat;
}
