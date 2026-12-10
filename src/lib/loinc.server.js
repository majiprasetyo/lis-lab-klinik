// Pencarian daftar LOINC Laboratorium Kemenkes (SATUSEHAT, lampiran v1.2) — data dimuat di server.
// This material contains content from LOINC (http://loinc.org). LOINC is copyright © 1995-2022,
// Regenstrief Institute, Inc. and the LOINC Committee and is available at no cost under the
// license at http://loinc.org/license. LOINC® is a registered United States trademark of
// Regenstrief Institute, Inc.
import DATA from "@/data/loinc-lab.json";
import { jenisKode } from "@/lib/loinc";

const SINONIM = {
  darah: ["blood", "bld"],
  serum: ["ser", "plasma"],
  plasma: ["plas", "serum"],
  urin: ["urine"],
  feses: ["stool", "tinja"],
  gula: ["glukosa", "glucose"],
  glukosa: ["glucose"],
  kolesterol: ["cholesterol"],
  hemoglobin: ["hb"],
  hb: ["hemoglobin"],
  leukosit: ["leukocytes", "wbc"],
  eritrosit: ["erythrocytes", "rbc"],
  trombosit: ["platelets"],
  ganja: ["mariyuana", "marijuana", "kanabinoid", "cannabinoid"],
  thc: ["mariyuana", "marijuana", "kanabinoid", "cannabinoid"],
  reduksi: ["glukosa", "glucose", "reducing"],
  bta: ["bakteri tahan asam", "acid fast"],
  sgot: ["ast", "aspartate"],
  sgpt: ["alt", "alanine"],
  ureum: ["urea"],
  hcg: ["kehamilan", "choriogonadotropin"],
  urinalisa: ["urine lengkap", "urinalysis"],
  urinalisis: ["urine lengkap", "urinalysis"],
};

function normal(t) {
  return String(t || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}.\-/ ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const INDEKS = DATA.map((r, i) => ({
  i,
  teks: normal([r.nama, r.display, r.kategori, r.code, r.spesimen, r.metode].join(" ")),
  nama: normal(r.nama),
  spesimen: normal(r.spesimen),
  satuan: normal(r.satuan),
}));

/**
 * Cari kode LOINC / Kemenkes. Semua kata harus cocok (atau sinonimnya);
 * hasil diurutkan: nama persis > awalan nama > spesimen & satuan sama dengan tes.
 */
function escRegex(t) {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Kata pendek (≤3 huruf) & angka harus cocok utuh, mis. "2" ≠ "12", "ast" ≠ "asto". */
function pencocok(k) {
  if (k.length > 3 && !/^\d+$/.test(k)) return (teks) => teks.includes(k);
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escRegex(k)}([^\\p{L}\\p{N}]|$)`, "u");
  return (teks) => re.test(teks);
}

const KULTUR = /\b(biakan|kultur|culture)\b/;

export function cariLoinc({ q, spesimen, satuan, limit = 30 } = {}) {
  const kata = normal(q)
    .split(" ")
    .filter((k) => k.length >= 2 || /^\d+$/.test(k));
  if (!kata.length) return { hasil: [], total: 0 };
  const sp = normal(spesimen);
  const sat = normal(satuan);
  const qn = normal(q);
  const mintaKultur = KULTUR.test(qn);
  const syarat = kata.map((k) => [k, ...(SINONIM[k] || [])].map(pencocok));

  const cocok = [];
  for (const x of INDEKS) {
    let skor = 0;
    let semua = true;
    let cakup = true;
    for (const alt of syarat) {
      if (!alt.some((f) => f(x.teks))) {
        semua = false;
        break;
      }
      if (alt.some((f) => f(x.nama))) skor += 3;
      else cakup = false;
    }
    if (!semua) continue;
    const namaPersis = x.nama === qn;
    const spesimenCocok = Boolean(
      sp && x.spesimen && (x.spesimen.includes(sp) || sp.includes(x.spesimen))
    );
    const satuanCocok = Boolean(sat && x.satuan && x.satuan === sat);
    if (namaPersis) skor += 40;
    else if (x.nama.startsWith(qn)) skor += 15;
    if (cakup) skor += 10;
    if (spesimenCocok) skor += 8;
    if (satuanCocok) skor += 6;
    if (!mintaKultur && KULTUR.test(x.nama)) skor -= 12;
    const r = DATA[x.i];
    if (r.ph === "Permintaan & Hasil") skor += 2;
    skor -= x.nama.length / 40;
    cocok.push({ skor, i: x.i, namaPersis, namaCakup: cakup, spesimenCocok, satuanCocok });
  }
  cocok.sort((a, b) => b.skor - a.skor);
  return {
    total: cocok.length,
    hasil: cocok
      .slice(0, Math.min(Number(limit) || 30, 50))
      .map(({ i, skor, namaPersis, namaCakup, spesimenCocok, satuanCocok }) => ({
        ...DATA[i],
        jenis: jenisKode(DATA[i].code),
        skor: Math.round(skor * 10) / 10,
        nama_persis: namaPersis,
        nama_cakup: namaCakup,
        spesimen_cocok: spesimenCocok,
        satuan_cocok: satuanCocok,
      })),
  };
}
