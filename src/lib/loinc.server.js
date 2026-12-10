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
  urin: ["urine", "urin"],
  feses: ["stool", "tinja"],
  gula: ["glukosa", "glucose"],
  glukosa: ["glucose"],
  kolesterol: ["cholesterol"],
  hemoglobin: ["hb"],
  hb: ["hemoglobin"],
  leukosit: ["leukocytes", "wbc"],
  eritrosit: ["erythrocytes", "rbc"],
  trombosit: ["platelets"],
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
export function cariLoinc({ q, spesimen, satuan, limit = 30 } = {}) {
  const kata = normal(q)
    .split(" ")
    .filter((k) => k.length >= 2);
  if (!kata.length) return { hasil: [], total: 0 };
  const sp = normal(spesimen);
  const sat = normal(satuan);
  const qn = normal(q);

  const cocok = [];
  for (const x of INDEKS) {
    let skor = 0;
    let semua = true;
    for (const k of kata) {
      const alternatif = [k, ...(SINONIM[k] || [])];
      if (!alternatif.some((a) => x.teks.includes(a))) {
        semua = false;
        break;
      }
      if (x.nama.includes(k)) skor += 3;
    }
    if (!semua) continue;
    if (x.nama === qn) skor += 40;
    else if (x.nama.startsWith(qn)) skor += 15;
    if (sp && x.spesimen && (x.spesimen.includes(sp) || sp.includes(x.spesimen))) skor += 8;
    if (sat && x.satuan && x.satuan === sat) skor += 6;
    const r = DATA[x.i];
    if (r.ph === "Permintaan & Hasil") skor += 2;
    skor -= x.nama.length / 40;
    cocok.push({ skor, i: x.i });
  }
  cocok.sort((a, b) => b.skor - a.skor);
  return {
    total: cocok.length,
    hasil: cocok.slice(0, Math.min(Number(limit) || 30, 50)).map(({ i }) => ({
      ...DATA[i],
      jenis: jenisKode(DATA[i].code),
    })),
  };
}
