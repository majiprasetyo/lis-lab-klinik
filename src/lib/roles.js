export const LAB_ROLES = [
  { value: "admin", label: "Admin", description: "Akses penuh termasuk pengguna, master, dan log audit" },
  { value: "pendaftaran", label: "Pendaftaran", description: "Pendaftaran pasien, sampling, dan serah hasil" },
  {
    value: "dokter",
    label: "Dokter",
    description: "Konsultasi klinis & penentuan pemeriksaan pasien tanpa surat pengantar",
  },
  {
    value: "kasir",
    label: "Kasir",
    description: "Penerimaan pembayaran, kuitansi, dan setoran harian",
  },
  { value: "analis", label: "Analis", description: "Pemeriksaan spesimen dan input hasil" },
  { value: "validator", label: "Validator", description: "Verifikasi dan validasi hasil" },
  { value: "mutu", label: "Mutu", description: "Pengelolaan mutu, master, dan audit" },
  { value: "pimpinan", label: "Pimpinan", description: "Pemantauan dan pelaporan" },
];

export const LAB_ROLE_VALUES = LAB_ROLES.map((r) => r.value);

export function labelPeran(value) {
  return LAB_ROLES.find((r) => r.value === value)?.label ?? "Belum ditetapkan";
}

export function isPlatformAdmin(user) {
  return user?.role === "admin";
}

export function isAdmin(user) {
  return isPlatformAdmin(user) || user?.lab_role === "admin";
}

/** Admin dan mutu mengelola data master (staf, pemeriksaan, nilai rujukan/kritis, alasan penolakan). */
export function canManageMaster(user) {
  return isAdmin(user) || user?.lab_role === "mutu";
}

export function canViewAudit(user) {
  return isAdmin(user) || user?.lab_role === "mutu";
}

export function canManageUsers(user) {
  return isAdmin(user);
}

/** Pendaftaran pasien dan pembuatan order. */
export function canRegister(user) {
  return isAdmin(user) || user?.lab_role === "pendaftaran";
}

/** Konsultasi dokter (antrean order tanpa surat pengantar). */
export function canKonsul(user) {
  return isAdmin(user) || user?.lab_role === "dokter";
}

/** Peran dokter murni (bukan admin) — hanya membuka modul konsul. */
export function isDokter(user) {
  return !isAdmin(user) && user?.lab_role === "dokter";
}

/** Sampling dan penerimaan spesimen. */
export function canHandleSpecimen(user) {
  return (
    isAdmin(user) || user?.lab_role === "pendaftaran" || user?.lab_role === "analis"
  );
}

/** Input dan verifikasi hasil pemeriksaan. */
export function canInputHasil(user) {
  return isAdmin(user) || user?.lab_role === "analis";
}

/** Validasi hasil dan koreksi hasil tervalidasi. */
export function canValidasiHasil(user) {
  return isAdmin(user) || user?.lab_role === "validator";
}

/** Melihat worklist hasil (analis, validator, admin). */
export function canAksesWorklist(user) {
  return isAdmin(user) || user?.lab_role === "analis" || user?.lab_role === "validator";
}

/** Rekap & pelaporan nilai kritis. */
export function canLihatRekapKritis(user) {
  return isAdmin(user) || ["validator", "mutu", "pimpinan"].includes(user?.lab_role);
}

/**
 * Terbitkan surat keterangan (selaras IZIN_TULIS.SuratKeterangan).
 * Surat sehat jasmani memuat keputusan medis → hanya admin & dokter.
 */
export function canTerbitkanSurat(user, jenis) {
  if (jenis === "sehat_jasmani") return isAdmin(user) || user?.lab_role === "dokter";
  return (
    isAdmin(user) || ["pendaftaran", "validator", "pimpinan", "dokter"].includes(user?.lab_role)
  );
}

/** Serah hasil kepada pasien/keluarga/pengirim. */
export function canSerahHasil(user) {
  return isAdmin(user) || user?.lab_role === "pendaftaran";
}

/** Laporan waktu tunggu (TAT). */
export function canLihatTat(user) {
  return isAdmin(user) || ["mutu", "pimpinan", "validator"].includes(user?.lab_role);
}

/** Melihat modul pemantapan mutu (QC, PME, uji banding, tindakan perbaikan). */
export function canLihatMutu(user) {
  return isAdmin(user) || ["analis", "mutu", "validator", "pimpinan"].includes(user?.lab_role);
}

/** Melihat rekap & publikasi Survei Kepuasan Masyarakat (SKM / IKM). */
export function canLihatSkm(user) {
  return (
    isAdmin(user) ||
    ["mutu", "pimpinan", "validator", "pendaftaran", "analis"].includes(user?.lab_role)
  );
}

/** Input QC harian dan tindakan perbaikan. */
export function canInputQc(user) {
  return isAdmin(user) || ["analis", "mutu"].includes(user?.lab_role);
}

/** Daftar & penanganan laporan insiden (TKK 10.1) — hanya mutu, admin, pimpinan. */
export function canLihatInsiden(user) {
  return isAdmin(user) || ["mutu", "pimpinan"].includes(user?.lab_role);
}

/** Kasir: transaksi pembayaran & kwitansi. */
export function canKasir(user) {
  return isAdmin(user) || user?.lab_role === "kasir";
}

/** Melihat modul kasir (kasir, admin, pimpinan, mutu untuk laporan). */
export function canLihatKasir(user) {
  return canKasir(user) || ["pimpinan", "mutu"].includes(user?.lab_role);
}

/** Menyetujui pembatalan pembayaran — admin atau pimpinan. */
export function canSetujuiBatal(user) {
  return isAdmin(user) || user?.lab_role === "pimpinan";
}

/** Integrasi SATUSEHAT — hanya admin. */
export function canManageSatusehat(user) {
  return isAdmin(user);
}

/** Cek peserta BPJS via Bridging PCare — pendaftaran, kasir, admin. */
export function canCekPcare(user) {
  return isAdmin(user) || ["pendaftaran", "kasir"].includes(user?.lab_role);
}

/** Pengaturan & log Bridging PCare — hanya admin. */
export function canManagePcare(user) {
  return isAdmin(user);
}

/** Kirim pelayanan ke PCare & tandai entri manual — admin dan kasir. */
export function canKirimPcare(user) {
  return isAdmin(user) || user?.lab_role === "kasir";
}

/** Fasilitas & SDM (alat, reagen, suhu, pelatihan, staff) — semua peran dapat membaca. */
export function canLihatFasilitas(user) {
  return (
    isAdmin(user) ||
    ["pendaftaran", "analis", "validator", "mutu", "pimpinan"].includes(user?.lab_role)
  );
}

/** Riwayat pemeriksaan dari aplikasi sebelumnya (selaras aturan baca RiwayatLama). */
export function canLihatRiwayatLama(user) {
  return (
    isAdmin(user) ||
    ["pendaftaran", "analis", "validator", "mutu", "pimpinan", "dokter"].includes(user?.lab_role)
  );
}

/** Menu Rekam Medis: hak akses sama dengan riwayat pemeriksaan lama (tanpa kasir). */
export const canLihatRekamMedis = canLihatRiwayatLama;
