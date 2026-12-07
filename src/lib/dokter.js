import { daftarAktif } from "@/lib/lab-api";

/** Staff berprofesi dokter — pilihan dokter penanggung jawab order. */
export function adalahDokter(s) {
  return /^dokter/i.test(String(s?.profesi || "").trim());
}

export async function daftarDokter() {
  const rows = await daftarAktif("Staff", {}, { sort: "nama", limit: 500 });
  return rows.filter(adalahDokter);
}