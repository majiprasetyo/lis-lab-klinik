// Label & penomoran dokumen klaim BPJS non kapitasi (SPTJM, surat pernyataan, kuitansi).
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";

export const BULAN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const BULAN_ROMAWI = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];

export const FORMAT_NOMOR_BAWAAN = "{urut}/LAB/{bulan_romawi}/{tahun}";

/** "2026-11" → "November 2026". */
export function labelBulanPeriode(periode) {
  const [tahun, bulan] = String(periode || "").split("-");
  const idx = Number(bulan) - 1;
  if (!tahun || idx < 0 || idx > 11) return "—";
  return `${BULAN_PANJANG[idx]} ${tahun}`;
}

export function labelJenisKlaim(jenis) {
  return LABEL_LAYANAN_BPJS[jenis] || "Semua layanan";
}

/** Isi penanda {urut}, {bulan_romawi}, {tahun} pada format nomor surat. */
export function nomorDariFormat(format, { urut = 1, periode } = {}) {
  const [tahun, bulan] = String(periode || "").split("-");
  const romawi = BULAN_ROMAWI[Number(bulan) - 1] || "";
  return String(format || FORMAT_NOMOR_BAWAAN)
    .replace(/\{urut\}/g, String(urut))
    .replace(/\{bulan_romawi\}/g, romawi)
    .replace(/\{tahun\}/g, tahun || "");
}