/**
 * Lompat ke isian wajib yang belum terisi di form pendaftaran.
 * Kunci = teks pada daftar "Lengkapi" (lihat `kurang` di pendaftaran.jsx).
 */
const TUJUAN = {
  pasien: { sel: 'input[placeholder^="Nama, RM"]' },
  "nama pasien baru": { label: "Nama lengkap" },
  "tgl lahir pasien baru": { label: "Tanggal lahir" },
  "jenis kelamin pasien baru": { label: "Jenis kelamin" },
  "alamat pasien baru": { id: "pasien-baru-nama" },
  "alamat domisili pasien baru": { id: "pasien-baru-nama" },
  "no. HP pasien baru": { label: "No. HP" },
  "sumber permintaan": { id: "sumber-permintaan" },
  "nomor kartu BPJS": { id: "isian-penjamin" },
  "jenis layanan BPJS": { label: "Jenis layanan BPJS" },
  "FKTP mitra": { label: "FKTP mitra" },
  "asal perujuk": { label: "Asal perujuk" },
  "nama faskes perujuk": { label: "Nama faskes perujuk" },
  "nama dokter pengirim": { label: "Nama dokter pengirim" },
  "nama dokter pengirim lengkap": { label: "Nama dokter pengirim" },
  "telepon pengirim": { label: "Telepon pengirim" },
  "tanggal surat": { label: "Tanggal surat" },
  diagnosis: { label: "Diagnosis klinis" },
  "kode ICD-10": { label: "Kode ICD-10" },
  "nama diagnosis ICD-10": { label: "Nama diagnosis ICD-10" },
  "asal ruang": { label: "Asal ruang / instansi" },
  "lokasi pengambilan": { label: "Lokasi pengambilan sampel" },
  "keperluan surat": { id: "isian-keperluan-surat" },
  "obat yang diminum": { id: "isian-obat-surat" },
  "persetujuan pemohon surat": { id: "isian-persetujuan-surat" },
  "pemeriksaan Surat Bebas Narkoba": { id: "cari-pemeriksaan" },
  "pemeriksaan Surat Keterangan Sehat": { id: "cari-pemeriksaan" },
  pemeriksaan: { id: "cari-pemeriksaan" },
  "alasan/keperluan pemeriksaan": { id: "isian-aps" },
  "pernyataan APS pasien": { id: "isian-aps" },
  "waktu pengambilan sampel": { label: "Waktu pengambilan sampel" },
  "nama pengambil di faskes perujuk": { label: "Nama pengambil di faskes perujuk" },
};

const ISIAN = "input:not([type=hidden]):not([disabled]), select, textarea, button";

function cariLabel(teks) {
  const semua = document.querySelectorAll("label > span:first-child");
  for (const span of semua) {
    const t = (span.textContent || "").replace(/\*\s*$/, "").trim();
    if (t === teks && span.offsetParent !== null) return span.parentElement;
  }
  return null;
}

/** Gulir ke isian `kunci` lalu fokuskan. Mengembalikan true bila ketemu. */
export function lompatKeIsian(kunci) {
  if (typeof document === "undefined") return false;
  const t = TUJUAN[kunci];
  if (!t) return false;
  let el = null;
  if (t.label) el = cariLabel(t.label);
  else if (t.id) el = document.getElementById(t.id);
  else if (t.sel) el = document.querySelector(t.sel);
  if (!el) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const target = el.matches(ISIAN) ? el : el.querySelector(ISIAN);
  target?.focus({ preventScroll: true });
  el.classList.add("ring-2", "ring-amber-400", "rounded");
  setTimeout(() => el.classList.remove("ring-2", "ring-amber-400", "rounded"), 1600);
  return true;
}
