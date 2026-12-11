// Alamat KTP (kolom tanpa awalan, data lama) dan alamat domisili (awalan "domisili_").
// Domisili hanya diisi bila pasien tinggal di alamat berbeda dari KTP.
import { gabungAlamat } from "@/lib/wilayah";
import { rapikanAlamat, rapikanJalan } from "@/lib/jalan";

export const AWALAN_DOMISILI = "domisili_";

/** Kolom alamat terstruktur (sama untuk KTP dan domisili). */
export const KOLOM_ALAMAT = [
  "alamat",
  "alamat_jalan",
  "rt",
  "rw",
  "provinsi_kode",
  "provinsi",
  "kabupaten_kode",
  "kabupaten",
  "kecamatan_kode",
  "kecamatan",
  "desa_kode",
  "desa",
];

/** Domisili berbeda dari KTP? (data lama tanpa isian dianggap sama). */
export function domisiliBeda(p) {
  return p?.domisili_sama === false;
}

/** Ambil satu blok alamat (KTP: awalan "", domisili: "domisili_") tanpa awalan. */
export function ambilAlamat(p, awalan = "") {
  const out = {};
  for (const k of KOLOM_ALAMAT) out[k] = p?.[awalan + k] ?? "";
  return out;
}

/** Data siap simpan untuk satu blok alamat (alamat gabungan dibuat otomatis). */
export function dataAlamat(form, awalan = "", manual = false) {
  const a = ambilAlamat(form, awalan);
  const jalan = rapikanJalan(a.alamat_jalan);
  const out = {};
  for (const k of KOLOM_ALAMAT) out[awalan + k] = String(a[k] || "");
  out[awalan + "alamat_jalan"] = jalan;
  out[awalan + "alamat"] = manual
    ? rapikanAlamat(a.alamat)
    : gabungAlamat({ ...a, alamat_jalan: jalan });
  return out;
}

/** Kosongkan blok domisili (domisili sama dengan KTP). */
export function domisiliKosong() {
  const out = { domisili_sama: true };
  for (const k of KOLOM_ALAMAT) out[AWALAN_DOMISILI + k] = "";
  return out;
}

/** Alamat untuk dihubungi/ditampilkan: domisili bila berbeda, selain itu KTP. */
export function alamatTinggal(p) {
  if (domisiliBeda(p)) {
    return p.domisili_alamat || gabungAlamat(ambilAlamat(p, AWALAN_DOMISILI)) || p?.alamat || "";
  }
  return p?.alamat || "";
}

/** Kolom domisili mentah untuk diteruskan apa adanya (proyeksi data pasien di server). */
export function kolomDomisili(p) {
  const out = { domisili_sama: !domisiliBeda(p) };
  for (const k of KOLOM_ALAMAT) out[AWALAN_DOMISILI + k] = p?.[AWALAN_DOMISILI + k] || "";
  return out;
}
