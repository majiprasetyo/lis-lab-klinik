// Kode pemeriksaan untuk SATUSEHAT: LOINC atau Kode Pemeriksaan Penunjang Nasional (Kemenkes).

export const SISTEM_LOINC = "http://loinc.org";
export const SISTEM_KEMKES = "http://terminology.kemkes.go.id/CodeSystem/examination";

/** Cek digit LOINC (algoritma Mod 10). */
export function loincSah(kode) {
  const m = /^(\d{1,7})-(\d)$/.exec(String(kode || "").trim());
  if (!m) return false;
  const balik = m[1].split("").reverse();
  const ganjil = balik
    .filter((_, i) => i % 2 === 0)
    .reverse()
    .join("");
  const genap = balik
    .filter((_, i) => i % 2 === 1)
    .reverse()
    .join("");
  const deret = String(Number(ganjil) * 2) + genap;
  const total = deret.split("").reduce((a, c) => a + Number(c), 0);
  return (10 - (total % 10)) % 10 === Number(m[2]);
}

/** Kode nasional Kemenkes: huruf prefiks + 6 digit, mis. X099080, PA099395, MK099001. */
export function kodeKemkes(kode) {
  return /^[A-Z]{1,3}\d{6}$/.test(
    String(kode || "")
      .trim()
      .toUpperCase()
  );
}

/** "loinc" | "kemkes" | "salah" | "" (kosong). */
export function jenisKode(kode) {
  const k = String(kode || "").trim();
  if (!k) return "";
  if (loincSah(k)) return "loinc";
  if (kodeKemkes(k)) return "kemkes";
  return "salah";
}

/** Sistem kode FHIR untuk dikirim ke SATUSEHAT. */
export function sistemKode(kode) {
  return jenisKode(kode) === "kemkes" ? SISTEM_KEMKES : SISTEM_LOINC;
}
