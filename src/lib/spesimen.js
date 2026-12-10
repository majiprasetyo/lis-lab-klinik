// Aturan spesimen: kode & barcode, pengelompokan, status, dan status order.
// Dipakai bersama oleh server (pembuatan spesimen) dan klien (label & tampilan).

export const SPECIMEN_STATUS = [
  { value: "menunggu_sampling", label: "Menunggu sampling", tone: "gray" },
  { value: "sudah_diambil", label: "Sudah diambil", tone: "blue" },
  { value: "diterima", label: "Diterima", tone: "green" },
  { value: "ditolak", label: "Ditolak", tone: "red" },
  { value: "dibuang", label: "Dibuang", tone: "gray" },
];

export function metaSpesimen(status) {
  return (
    SPECIMEN_STATUS.find((s) => s.value === status) || {
      value: status,
      label: status || "—",
      tone: "gray",
    }
  );
}

/** Dua identitas yang wajib dicocokkan petugas sebelum sampling. */
export const IDENTITAS_DICEK = [
  { value: "nama", label: "Nama pasien" },
  { value: "tgl_lahir", label: "Tanggal lahir" },
  { value: "no_registrasi", label: "No. registrasi (no. lab)" },
  { value: "nik", label: "NIK" },
];

export function labelIdentitas(nilai) {
  return IDENTITAS_DICEK.find((i) => i.value === nilai)?.label || nilai;
}

function dasarKode(jenis) {
  const teks = String(jenis || "Lainnya")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return teks.slice(0, 3) || "LN";
}

/** Kode pendek jenis spesimen, unik dalam satu order (mis. DAR, SER, URI). */
export function kodeSpesimen(jenis, dipakai = new Set()) {
  const dasar = dasarKode(jenis);
  let kode = dasar;
  let i = 2;
  while (dipakai.has(kode)) {
    kode = `${dasar}${i}`;
    i += 1;
  }
  dipakai.add(kode);
  return kode;
}

export function barcodeSpesimen(noLab, kode) {
  return `${noLab}-${kode}`;
}

/**
 * Isi batang barcode di label: versi ringkas tanpa "LK-" dan tanda hubung
 * (LK-261209-0004-DAR → 2612090004DAR). Angka dikodekan dua per simbol sehingga
 * garis cukup lebar untuk scanner 1D dan printer label 203 dpi.
 */
export function isiBarcodeLabel(barcode) {
  return String(barcode || "")
    .trim()
    .toUpperCase()
    .replace(/^LK-(\d{6})-(\d{4})(?:-|$)/, "$1$2");
}

/** Kebalikan isiBarcodeLabel: hasil pindai ringkas → barcode/no. lab lengkap. */
export function barcodeDariPindaian(teks) {
  const kode = String(teks || "")
    .trim()
    .toUpperCase();
  const m = kode.match(/^(\d{6})(\d{4})(.*)$/);
  if (!m) return kode;
  return `LK-${m[1]}-${m[2]}${m[3] ? `-${m[3].replace(/^-/, "")}` : ""}`;
}

/**
 * Pemeriksaan langsung tanpa spesimen (mis. tinggi/berat badan, tensi, tes Ishihara):
 * ditandai lewat Jenis spesimen di master pemeriksaan. Item seperti ini tidak dibuatkan
 * spesimen/label dan langsung tampil di worklist setelah order dibayar.
 */
export const JENIS_TANPA_SPESIMEN = "Tanpa spesimen (pemeriksaan langsung)";

export function tanpaSpesimen(jenis) {
  return /^tanpa\s+spesimen/i.test(String(jenis || "").trim());
}

/** Jumlah label = jumlah kelompok jenis spesimen, kecuali pemeriksaan tanpa spesimen. */
export function jumlahLabel(jenisList = []) {
  return jenisList.filter((j) => !tanpaSpesimen(j)).length;
}

/** Status order yang sudah lolos pembayaran — item tanpa spesimen boleh dikerjakan. */
export const STATUS_SIAP_PERIKSA = [
  "sampling",
  "diterima",
  "diperiksa",
  "selesai",
  "diserahkan",
  "perlu_sampel_ulang",
];

/** Kelompokkan item pemeriksaan per jenis spesimen — sama dengan pengelompokan label. */
export function kelompokSpesimen(items = []) {
  const map = new Map();
  items.forEach((it) => {
    const jenis = it.jenis_spesimen || "Lainnya";
    if (!map.has(jenis)) map.set(jenis, []);
    map.get(jenis).push(it);
  });
  return [...map.entries()].map(([jenis, daftar]) => ({
    jenis,
    jumlah: daftar.length,
    volume: daftar.find((d) => d.volume_spesimen)?.volume_spesimen || "",
  }));
}

/** Rencana spesimen sebuah order: satu per jenis spesimen, barcode unik. */
export function rencanaSpesimen(noLab, items = []) {
  const dipakai = new Set();
  const perluSpesimen = items.filter((it) => !tanpaSpesimen(it.jenis_spesimen));
  return kelompokSpesimen(perluSpesimen).map((g) => {
    const kode = kodeSpesimen(g.jenis, dipakai);
    return {
      jenis_spesimen: g.jenis,
      kode,
      barcode: barcodeSpesimen(noLab, kode),
      volume: g.volume,
      jumlah: g.jumlah,
    };
  });
}

/**
 * Status order mengikuti spesimen terbaru per jenis spesimen:
 * ada yang ditolak → perlu sampel ulang; semua selesai → diterima.
 */
export function statusOrderDariSpesimen(spesimen = []) {
  if (!spesimen.length) return null;
  const terbaru = new Map();
  [...spesimen]
    .sort((a, b) => String(a.created_date || "").localeCompare(String(b.created_date || "")))
    .forEach((s) => terbaru.set(s.jenis_spesimen, s));
  const daftar = [...terbaru.values()];
  if (daftar.some((s) => s.status === "ditolak")) return "perlu_sampel_ulang";
  if (daftar.every((s) => s.status === "diterima" || s.status === "dibuang")) return "diterima";
  return null;
}

export function urutSpesimen(a, b) {
  return String(a.created_date || "").localeCompare(String(b.created_date || ""));
}

/** Spesimen yang labelnya masih perlu dicetak (bukan riwayat ditolak/dibuang). */
export function spesimenBerlabel(spesimen = []) {
  return spesimen.filter((s) => s.status !== "ditolak" && s.status !== "dibuang");
}