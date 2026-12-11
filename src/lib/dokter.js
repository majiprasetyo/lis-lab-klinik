import { daftarAktif } from "@/lib/lab-api";

/** Staff berprofesi dokter — pilihan dokter penanggung jawab order. */
export function adalahDokter(s) {
  return /^dokter/i.test(String(s?.profesi || "").trim());
}

/**
 * Dokter penanggung jawab bawaan untuk order baru: yang ditandai di data staff,
 * atau satu-satunya dokter bila hanya ada satu. Kosong bila tidak bisa ditentukan.
 */
export function dokterBawaan(daftar) {
  const dokter = (daftar || []).filter(adalahDokter);
  const ditandai = dokter.find((d) => d.dokter_pj_bawaan === true);
  if (ditandai) return ditandai;
  return dokter.length === 1 ? dokter[0] : null;
}

export async function daftarDokter() {
  const rows = await daftarAktif("Staff", {}, { sort: "nama", limit: 500 });
  return rows.filter(adalahDokter);
}
