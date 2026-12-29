// Panel tes narkoba (NAPZA) 6 parameter, urutan sama dengan e-Labkesda "NAPZA / (TES NAPZA)".
// Kode LOINC: metode skrining pada urine (src/data/loinc-lab.json).

export const PAKET_NAPZA = { kode: "PK-NAPZA6", nama: "Tes NAPZA (6 Parameter)" };

export const KATALOG_NAPZA = [
  {
    kode: "NAPZA-COC",
    singkatan: "COC",
    nama: "Kokain (COC)",
    nama_en: "Cocaine (COC)",
    alias: ["Kokain", "Cocaine", "Cocain", "Coccain"],
    loinc_code: "19359-9",
    loinc_display: "Cocaine [Presence] in Urine by Screen method",
  },
  {
    kode: "NAPZA-AMP",
    singkatan: "AMP",
    nama: "Amfetamin (AMP)",
    nama_en: "Amphetamine (AMP)",
    alias: ["Amfetamin", "Amphetamine", "Amphetamin"],
    loinc_code: "19343-3",
    loinc_display: "Amphetamine [Presence] in Urine by Screen method",
  },
  {
    kode: "NAPZA-MET",
    singkatan: "MET",
    nama: "Metamfetamin (MET)",
    nama_en: "Methamphetamine (MET)",
    alias: ["Metamfetamin", "Methamphetamine", "Metamphetamin", "Methamphetamin"],
    loinc_code: "19554-5",
    loinc_display: "Methamphetamine [Presence] in Urine by Screen method",
  },
  {
    kode: "NAPZA-THC",
    singkatan: "THC",
    nama: "Ganja (THC)",
    nama_en: "Marijuana (THC)",
    alias: ["Ganja", "Marijuana", "Mariyuana", "Kanabinoid", "Cannabis"],
    loinc_code: "18282-4",
    loinc_display: "Cannabinoids [Presence] in Urine by Screen method",
  },
  {
    kode: "NAPZA-MOP",
    singkatan: "MOP",
    nama: "Morfin (MOP)",
    nama_en: "Morphine (MOP)",
    alias: ["Morfin", "Morphine", "Morphin"],
    loinc_code: "19597-4",
    loinc_display: "Morphine [Presence] in Urine by Screen method",
  },
  {
    kode: "NAPZA-BZO",
    singkatan: "BZO",
    nama: "Benzodiazepin (BZO)",
    nama_en: "Benzodiazepine (BZO)",
    alias: ["Benzodiazepin", "Benzodiazepine", "Benzodiazepines", "Benzodiazephyne"],
    loinc_code: "14316-4",
    loinc_display: "Benzodiazepines [Presence] in Urine by Screen method",
  },
];

const rapi = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Sebutan lain yang biasa diketik petugas saat mencari parameter NAPZA. */
const SEBUTAN = { MET: "sabu shabu", THC: "cimeng mariyuana", MOP: "opiat opiate heroin putaw" };

/** Kata kunci pencarian tambahan untuk tes narkoba (kosong bila bukan tes narkoba). */
export function kataKunciNapza(t) {
  if (!t?.tes_narkoba) return "";
  const def = KATALOG_NAPZA.find((d) => cariTesNapza([t], d));
  return [
    "tes narkoba napza narkotika drug toksikologi surat bebas narkoba skbn",
    ...(def ? [...def.alias, def.singkatan, SEBUTAN[def.singkatan] || ""] : []),
  ]
    .join(" ")
    .toLowerCase();
}

/** Cari tes NAPZA urine yang sudah ada: kode, atau nama/alias dengan atau tanpa singkatan. */
export function cariTesNapza(tests, def) {
  const nama = new Set();
  for (const n of [def.nama, ...def.alias, def.singkatan]) {
    nama.add(rapi(n));
    nama.add(rapi(n + def.singkatan));
  }
  return (
    tests.find((t) => String(t.kode || "").toUpperCase() === def.kode) ||
    tests.find(
      (t) => nama.has(rapi(t.nama)) && (!t.jenis_spesimen || /urin/i.test(t.jenis_spesimen))
    )
  );
}

/** "150.000", "Rp 150000" → 150000; isian lain → null. */
export function bacaTarif(teks) {
  const t = String(teks ?? "")
    .replace(/^\s*rp\.?/i, "")
    .trim();
  return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(t) ? Number(t.replace(/\./g, "")) : null;
}
