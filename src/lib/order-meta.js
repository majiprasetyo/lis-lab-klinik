// Label, warna, dan urutan status order / item pemeriksaan.
export const ORDER_STATUS = [
  { value: "menunggu_konsul", label: "Menunggu konsultasi", tone: "orange" },
  { value: "terdaftar", label: "Terdaftar", tone: "blue" },
  { value: "menunggu_bayar", label: "Menunggu bayar", tone: "yellow" },
  { value: "sampling", label: "Sampling", tone: "teal" },
  { value: "diterima", label: "Diterima", tone: "teal" },
  { value: "diperiksa", label: "Diperiksa", tone: "yellow" },
  { value: "selesai", label: "Selesai", tone: "green" },
  { value: "diserahkan", label: "Diserahkan", tone: "purple" },
  { value: "perlu_sampel_ulang", label: "Perlu sampel ulang", tone: "red" },
  { value: "batal", label: "Batal", tone: "gray" },
];

export const ITEM_STATUS = [
  { value: "menunggu", label: "Menunggu", tone: "gray" },
  { value: "diperiksa", label: "Diperiksa", tone: "yellow" },
  { value: "diverifikasi", label: "Diverifikasi", tone: "blue" },
  { value: "divalidasi", label: "Divalidasi", tone: "green" },
];

export const PRIORITAS = [
  { value: "rutin", label: "Rutin" },
  { value: "cito", label: "CITO" },
];

export function metaOrder(status) {
  return ORDER_STATUS.find((s) => s.value === status) || { value: status, label: status || "—", tone: "gray" };
}

export function metaItem(status) {
  return ITEM_STATUS.find((s) => s.value === status) || { value: status, label: status || "—", tone: "gray" };
}

export function labelPrioritas(v) {
  return PRIORITAS.find((p) => p.value === v)?.label || "—";
}

/** Cito selalu di atas, lalu tanggal permintaan terbaru. */
export function urutkanOrder(a, b) {
  const ca = a.prioritas === "cito" ? 0 : 1;
  const cb = b.prioritas === "cito" ? 0 : 1;
  if (ca !== cb) return ca - cb;
  return String(b.tgl_permintaan || "").localeCompare(String(a.tgl_permintaan || ""));
}