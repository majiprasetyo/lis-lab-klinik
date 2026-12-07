// Teks cepat: definisi modul dan perilaku chip isian teks bebas.

export const MODUL_QUICKTEXT = [
  { value: "pendaftaran", label: "Pendaftaran" },
  { value: "konsul", label: "Konsul dokter jaga" },
  { value: "spesimen", label: "Sampling & spesimen" },
  { value: "hasil", label: "Input & koreksi hasil" },
  { value: "kritis", label: "Lapor nilai kritis" },
  { value: "serah", label: "Penyerahan hasil" },
  { value: "kasir", label: "Kasir" },
  { value: "mutu", label: "Mutu & keselamatan" },
  { value: "lainnya", label: "Lainnya" },
];

export function labelModulQuickText(v) {
  return MODUL_QUICKTEXT.find((m) => m.value === v)?.label || "Lainnya";
}

/** Nilai baku yang punya perilaku khusus di formulir. */
export const LOKASI_SAMPEL_KIRIMAN = "Diambil di faskes perujuk (sampel kiriman)";
export const LOKASI_DEFAULT = "Ruang Sampling Labkes";
export const ASAL_KONSUL = "Dokter Jaga Labkes";

/** Mode chip: "ganti" menimpa isi, "tambah" menyisipkan teks ke isi yang ada. */
export function terapkanChip(nilai, teks, mode = "ganti", multiline = false) {
  const lama = String(nilai || "");
  if (mode !== "tambah") return teks;
  const pemisah = multiline ? "\n" : ",";
  const bagian = lama
    .split(pemisah)
    .map((s) => s.trim())
    .filter(Boolean);
  if (bagian.includes(teks)) return lama;
  if (!lama.trim()) return teks;
  return `${lama.replace(/\s+$/, "")}${multiline ? "\n" : ", "}${teks}`;
}

/** Apakah chip sudah terwakili di isi field saat ini. */
export function chipTerpilih(nilai, teks, multiline = false) {
  return String(nilai || "")
    .split(multiline ? "\n" : ",")
    .map((s) => s.trim())
    .includes(teks);
}