// Peserta Prolanis (DM / hipertensi) dan PRB dari hasil cek peserta PCare:
// penjamin BPJS + jenis layanan Prolanis/PRB, serta saran data klinis awal.

const DM = {
  diagnosis: "Diabetes melitus tipe 2",
  kode: "E11.9",
  display: "Type 2 diabetes mellitus without complications",
};
const HT = {
  diagnosis: "Hipertensi esensial",
  kode: "I10",
  display: "Essential (primary) hypertension",
};

/** Program dari teks pstProl/pstPrb PCare (mis. "DM", "HT", "DIABETES MELITUS"). */
export function programProlanis(hasil) {
  const prol = String(hasil?.prolanis || "").trim();
  const prb = String(hasil?.prb || "").trim();
  const teks = `${prol} ${prb}`.toUpperCase();
  const dm = /\bDM\b|DIABET/.test(teks);
  const ht = /\bHT\b|HIPERTENSI|HYPERTENSI/.test(teks);
  return { ikut: !!(prol || prb), prolanis: prol, prb, dm, ht };
}

/** Label singkat untuk notifikasi, mis. "Prolanis DM". */
export function labelProgram(p) {
  const jenis = [p.dm ? "DM" : "", p.ht ? "HT" : ""].filter(Boolean).join(" + ");
  const nama = p.prolanis ? "Prolanis" : "PRB";
  return jenis ? `${nama} ${jenis}` : `${nama} ${p.prolanis || p.prb}`.trim();
}

/** Saran diagnosis klinis dari program (diisi hanya bila kolom masih kosong). */
export function saranKlinisProlanis(p) {
  const daftar = [p.dm ? DM : null, p.ht ? HT : null].filter(Boolean);
  if (!daftar.length) return {};
  return {
    diagnosis_klinis: daftar.map((d) => d.diagnosis).join("; "),
    diagnosis_icd10_kode: daftar[0].kode,
    diagnosis_icd10_display: daftar[0].display,
  };
}
