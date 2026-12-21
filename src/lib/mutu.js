// Label, pemetaan, dan perhitungan bersama modul Mutu & Keselamatan.

export const JENIS_INDIKATOR = [
  { value: "teknis", label: "Teknis" },
  { value: "manajemen", label: "Manajemen" },
  { value: "nasional", label: "Nasional" },
];

export const SUMBER_INDIKATOR = [
  { value: "tat", label: "TAT hasil (otomatis)" },
  { value: "penolakan_spesimen", label: "Penolakan spesimen (otomatis)" },
  { value: "lapor_kritis", label: "Pelaporan nilai kritis (otomatis)" },
  { value: "identifikasi", label: "Identifikasi pasien (otomatis)" },
  { value: "qc_diterima", label: "QC diterima (otomatis)" },
  { value: "pme", label: "PME memuaskan (otomatis)" },
  { value: "skm", label: "Kepuasan pasien / SKM (otomatis)" },
  { value: "manual", label: "Manual" },
];

export const ARAH_INDIKATOR = [
  { value: "tinggi_baik", label: "Lebih tinggi lebih baik" },
  { value: "rendah_baik", label: "Lebih rendah lebih baik" },
];

export const FREKUENSI_INDIKATOR = [
  { value: "bulanan", label: "Bulanan" },
  { value: "triwulan", label: "Triwulan" },
];

export const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function labelDari(daftar, value, kosong = "—") {
  if (value === null || value === undefined || value === "") return kosong;
  return daftar.find((d) => d.value === value)?.label ?? value;
}

export const labelJenisIndikator = (v) => labelDari(JENIS_INDIKATOR, v);
export const labelSumberIndikator = (v) => labelDari(SUMBER_INDIKATOR, v);
export const labelArah = (v) => labelDari(ARAH_INDIKATOR, v);
export const labelFrekuensi = (v) => labelDari(FREKUENSI_INDIKATOR, v);

export function capaiTarget(nilai, target, arah) {
  if (nilai === null || nilai === undefined || nilai === "") return null;
  if (target === null || target === undefined || target === "") return null;
  const n = Number(nilai);
  const t = Number(target);
  return arah === "rendah_baik" ? n <= t : n >= t;
}

export function periodeHariIni() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

export function labelPeriode(periode) {
  const [y, m] = String(periode || "").split("-");
  const nama = NAMA_BULAN[Number(m) - 1];
  return nama ? `${nama} ${y}` : "—";
}

export function periodeTahun(tahun) {
  return Array.from({ length: 12 }, (_, i) => `${tahun}-${String(i + 1).padStart(2, "0")}`);
}

export function tahunDari(periode) {
  return String(periode || "").slice(0, 4);
}

// ——— Insiden (TKK 10.1) ———

export const JENIS_INSIDEN = [
  { value: "ktd", label: "KTD — Kejadian Tidak Diharapkan" },
  { value: "knc", label: "KNC — Kejadian Nyaris Cedera" },
  { value: "ktc", label: "KTC — Kejadian Tidak Cedera" },
  { value: "kpc", label: "KPC — Kejadian Potensial Cedera" },
  { value: "sentinel", label: "Kejadian Sentinel" },
];

export const STATUS_INSIDEN = [
  { value: "dilaporkan", label: "Dilaporkan" },
  { value: "investigasi", label: "Investigasi" },
  { value: "selesai", label: "Selesai" },
];

export const GRADING_RISIKO = [
  { value: "biru", label: "Biru — risiko rendah" },
  { value: "hijau", label: "Hijau — risiko sedang" },
  { value: "kuning", label: "Kuning — risiko tinggi" },
  { value: "merah", label: "Merah — risiko ekstrem" },
];

export const WARNA_GRADING = {
  biru: "bg-sky-100 text-sky-700 border-sky-200",
  hijau: "bg-emerald-100 text-emerald-700 border-emerald-200",
  kuning: "bg-yellow-100 text-yellow-800 border-yellow-300",
  merah: "bg-red-100 text-red-700 border-red-200",
};

export function skorRisiko(dampak, kemungkinan) {
  const d = Number(dampak) || 0;
  const k = Number(kemungkinan) || 0;
  return d && k ? d * k : 0;
}

export function tingkatDariSkor(skor) {
  const s = Number(skor) || 0;
  if (s >= 17) return "ekstrem";
  if (s >= 10) return "tinggi";
  if (s >= 5) return "sedang";
  return "rendah";
}

export function gradingDariSkor(skor) {
  const t = tingkatDariSkor(skor);
  return t === "ekstrem" ? "merah" : t === "tinggi" ? "kuning" : t === "sedang" ? "hijau" : "biru";
}

export const WARNA_TINGKAT = {
  rendah: "bg-emerald-100 text-emerald-700 border-emerald-200",
  sedang: "bg-yellow-100 text-yellow-800 border-yellow-300",
  tinggi: "bg-orange-100 text-orange-700 border-orange-200",
  ekstrem: "bg-red-100 text-red-700 border-red-200",
};

export const WARNA_SEL_MATRIKS = {
  rendah: "bg-emerald-50 text-emerald-800",
  sedang: "bg-yellow-100 text-yellow-900",
  tinggi: "bg-orange-200 text-orange-900",
  ekstrem: "bg-red-300 text-red-900",
};

// ——— Register risiko (TKK 8) ———

export const PROSES_RISIKO = [
  { value: "pra_analitik", label: "Pra-analitik" },
  { value: "analitik", label: "Analitik" },
  { value: "pasca_analitik", label: "Pasca-analitik" },
  { value: "k3", label: "K3" },
  { value: "fasilitas", label: "Fasilitas" },
  { value: "lainnya", label: "Lainnya" },
];

export const STATUS_RISIKO = [
  { value: "terbuka", label: "Terbuka" },
  { value: "dalam_proses", label: "Dalam proses" },
  { value: "terpantau", label: "Terpantau" },
  { value: "ditutup", label: "Ditutup" },
];

export const TINGKAT_RISIKO = [
  { value: "rendah", label: "Rendah" },
  { value: "sedang", label: "Sedang" },
  { value: "tinggi", label: "Tinggi" },
  { value: "ekstrem", label: "Ekstrem" },
];

// ——— Keluhan (TKK 3.1) ———

export const SUMBER_KELUHAN = [
  { value: "pasien", label: "Pasien" },
  { value: "pengirim", label: "Pengirim" },
  { value: "instansi", label: "Instansi" },
  { value: "petugas", label: "Petugas" },
];

export const SALURAN_KELUHAN = [
  { value: "langsung", label: "Langsung" },
  { value: "telepon", label: "Telepon" },
  { value: "wa", label: "WhatsApp" },
  { value: "kotak_saran", label: "Kotak saran" },
  { value: "skm", label: "SKM" },
];

export const STATUS_KELUHAN = [
  { value: "baru", label: "Baru" },
  { value: "diproses", label: "Diproses" },
  { value: "selesai", label: "Selesai" },
];

// ——— Dokumen terkendali (MI 1) ———

export const JENIS_DOKUMEN = [
  { value: "kebijakan", label: "Kebijakan" },
  { value: "pedoman", label: "Pedoman" },
  { value: "panduan", label: "Panduan" },
  { value: "spo", label: "SPO" },
  { value: "formulir", label: "Formulir" },
  { value: "program_kerja", label: "Program kerja" },
];

export const STATUS_DOKUMEN = [
  { value: "draf", label: "Draf" },
  { value: "berlaku", label: "Berlaku" },
  { value: "kedaluwarsa", label: "Kedaluwarsa" },
  { value: "dicabut", label: "Dicabut" },
];

export const TONE_DOKUMEN = {
  draf: "gray",
  berlaku: "green",
  kedaluwarsa: "yellow",
  dicabut: "red",
};

// ——— Pemetaan bukti akreditasi ———

export const KELOMPOK_AKREDITASI = [
  {
    kode: "SKP",
    nama: "Standar Keselamatan Pasien",
    standar: [
      { kode: "SKP 1", nama: "Identifikasi pasien", modul: "identitas" },
      { kode: "SKP 2", nama: "Komunikasi yang efektif — nilai kritis", modul: "nilai_kritis" },
    ],
  },
  {
    kode: "TKK",
    nama: "Standar Tata Kelola Klinis",
    standar: [
      { kode: "TKK 3.1", nama: "Kepuasan pelanggan & penanganan keluhan", modul: "keluhan" },
      { kode: "TKK 3.2", nama: "Pelaporan nilai kritis", modul: "nilai_kritis" },
      { kode: "TKK 4.3", nama: "Pelayanan laboratorium — indikator mutu", modul: "indikator" },
      { kode: "TKK 5", nama: "Indikator mutu pelayanan", modul: "indikator" },
      { kode: "TKK 8", nama: "Manajemen risiko", modul: "risiko" },
      { kode: "TKK 9", nama: "Tinjauan manajemen", modul: "review" },
      { kode: "TKK 10.1", nama: "Pelaporan & penanganan insiden", modul: "insiden" },
    ],
  },
  {
    kode: "MI",
    nama: "Standar Manajemen Informasi",
    standar: [
      { kode: "MI 1", nama: "Dokumen terkendali & sosialisasi", modul: "dokumen" },
      { kode: "MI 2.2", nama: "Penolakan spesimen", modul: "penolakan" },
      { kode: "MI 3", nama: "Nilai rujukan", modul: "rujukan" },
      { kode: "MI 4.1", nama: "Waktu tunggu hasil (TAT)", modul: "tat" },
    ],
  },
  {
    kode: "MFK",
    nama: "Standar Manajemen Fasilitas & Keselamatan",
    standar: [
      { kode: "MFK 2.1", nama: "Pemantauan suhu & kelembaban", modul: "suhu" },
      { kode: "MFK 4.1", nama: "Pemeliharaan & kalibrasi alat", modul: "alat" },
      { kode: "MFK 4.4", nama: "Pengelolaan reagen & bahan", modul: "reagen" },
    ],
  },
  {
    kode: "KKS",
    nama: "Standar Kualifikasi & Kompetensi Staf",
    standar: [
      { kode: "KKS", nama: "Kualifikasi, kompetensi, dan pelatihan staf", modul: "sdm" },
    ],
  },
  {
    kode: "PM",
    nama: "Standar Pemantapan Mutu",
    standar: [
      { kode: "PM 1.1", nama: "Pemantapan mutu eksternal (PME)", modul: "pme" },
      { kode: "PM 1.2", nama: "Uji banding antar alat/metode", modul: "banding" },
      { kode: "PM 4", nama: "Pemantapan mutu internal & tindakan perbaikan", modul: "qc" },
    ],
  },
];

export function standarDari(kodeKelompok) {
  return KELOMPOK_AKREDITASI.find((k) => k.kode === kodeKelompok)?.standar ?? [];
}