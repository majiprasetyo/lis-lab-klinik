/** Label & hitungan bersama untuk modul pemantapan mutu (QC, PME, uji banding). */

export const LEVEL_QC = ["1", "2", "3"];

export const STATUS_LOT = [
  { value: "baseline", label: "Baseline", tone: "yellow" },
  { value: "aktif", label: "Aktif", tone: "green" },
  { value: "selesai", label: "Selesai", tone: "gray" },
];

export const STATUS_QC = [
  { value: "diterima", label: "Diterima", tone: "green" },
  { value: "peringatan", label: "Peringatan", tone: "yellow" },
  { value: "ditolak", label: "Ditolak", tone: "red" },
];

export const ATURAN_QC = {
  "1-2s": "1-2s — satu titik di luar 2SD",
  "1-3s": "1-3s — satu titik di luar 3SD",
  "2-2s": "2-2s — dua titik berurutan > 2SD pada sisi yang sama",
  "R-4s": "R-4s — selisih dua level > 4SD",
};

export function labelAturan(kode) {
  return ATURAN_QC[kode] || kode || "—";
}

export function metaStatusQc(value) {
  return STATUS_QC.find((s) => s.value === value) || { label: value || "—", tone: "gray" };
}

export function metaLot(value) {
  return STATUS_LOT.find((s) => s.value === value) || { label: value || "—", tone: "gray" };
}

export const JENIS_KONTROL = [
  { value: "positif", label: "Positif" },
  { value: "negatif", label: "Negatif" },
  { value: "bertingkat", label: "Bertingkat / skor" },
];

export const SUMBER_TINDAKAN = [
  { value: "qc", label: "QC" },
  { value: "pme", label: "PME" },
  { value: "keluhan", label: "Keluhan" },
  { value: "insiden", label: "Insiden" },
  { value: "lainnya", label: "Lainnya" },
];

export function labelSumber(value) {
  return SUMBER_TINDAKAN.find((s) => s.value === value)?.label || value || "—";
}

export const KATEGORI_EQE = [
  { value: "memuaskan", label: "Memuaskan", tone: "green" },
  { value: "peringatan", label: "Peringatan", tone: "yellow" },
  { value: "tidak_memuaskan", label: "Tidak memuaskan", tone: "red" },
];

export function metaKategoriEqa(value) {
  return KATEGORI_EQE.find((s) => s.value === value) || { label: value || "—", tone: "gray" };
}

/** n, mean, SD (n−1) dan CV% dari daftar angka. */
export function statistik(nilai) {
  const xs = (nilai || [])
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
  const n = xs.length;
  if (!n) return { n: 0, mean: null, sd: null, cv: null };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd =
    n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
  const cv = mean && sd !== null ? (sd / mean) * 100 : null;
  return { n, mean, sd, cv };
}

function keAngka(teks) {
  const s = String(teks ?? "").trim();
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Tempel dua kolom dari Excel: "12,5<TAB>13,1" per baris. */
export function parsePasangan(teks) {
  return String(teks || "")
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((baris) => {
      let bag = baris.split(/[\t;]+/).map((s) => s.trim()).filter(Boolean);
      if (bag.length < 2) bag = baris.split(/\s+/).map((s) => s.trim()).filter(Boolean);
      if (bag.length < 2) bag = baris.split(",").map((s) => s.trim());
      if (bag.length < 2) return null;
      const a = keAngka(bag[0]);
      const b = keAngka(bag[1]);
      return a !== null && b !== null ? { a, b } : null;
    })
    .filter(Boolean);
}

/** Daftar angka dari teks (dipisah baris, spasi, koma, atau titik koma). */
export function parseAngka(teks) {
  return String(teks || "")
    .split(/[\s,;]+/)
    .map((s) => keAngka(s))
    .filter((v) => v !== null);
}

/** Ringkasan uji banding: rata-rata selisih, bias %, dan korelasi r. */
export function hitungBanding(pasangan) {
  const data = (pasangan || []).filter(
    (p) => Number.isFinite(Number(p?.a)) && Number.isFinite(Number(p?.b))
  );
  const n = data.length;
  if (n < 2) return { n, rata_selisih: null, bias_persen: null, r: null };
  const meanA = data.reduce((s, p) => s + Number(p.a), 0) / n;
  const meanB = data.reduce((s, p) => s + Number(p.b), 0) / n;
  const selisih = data.reduce((s, p) => s + (Number(p.b) - Number(p.a)), 0) / n;
  let atas = 0;
  let bawahA = 0;
  let bawahB = 0;
  data.forEach((p) => {
    const da = Number(p.a) - meanA;
    const db = Number(p.b) - meanB;
    atas += da * db;
    bawahA += da * da;
    bawahB += db * db;
  });
  const r = bawahA > 0 && bawahB > 0 ? atas / Math.sqrt(bawahA * bawahB) : null;
  return {
    n,
    rata_selisih: selisih,
    bias_persen: meanA ? (selisih / meanA) * 100 : null,
    r,
  };
}

/** Ringkasan verifikasi metode: CV% presisi dan bias% akurasi. */
export function hitungVerifikasi(presisi, akurasi) {
  const st = statistik(presisi);
  const akurat = (akurasi || []).filter(
    (p) => Number(p?.target) && Number.isFinite(Number(p?.terukur))
  );
  const bias = akurat.length
    ? (akurat.reduce(
        (s, p) => s + ((Number(p.terukur) - Number(p.target)) / Number(p.target)) * 100,
        0
      ) /
        akurat.length)
    : null;
  return { cv: st.cv, mean: st.mean, sd: st.sd, n: st.n, bias };
}

export function bulat(v, desimal = 2) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  const p = 10 ** desimal;
  return Math.round(Number(v) * p) / p;
}