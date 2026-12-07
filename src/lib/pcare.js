// Label & pembanding status cek peserta Bridging PCare (dipakai klien).

export const PCARE_STATUS = {
  belum_dicek: { label: "Belum dicek", tone: "gray" },
  aktif: { label: "Peserta aktif", tone: "green" },
  tidak_aktif: { label: "Peserta tidak aktif", tone: "red" },
  gagal: { label: "Cek gagal", tone: "gray" },
};

export function metaPcare(nilai) {
  return PCARE_STATUS[nilai] || PCARE_STATUS.belum_dicek;
}

/** Field pasien yang dapat dilengkapi dari data PCare. */
export const PCARE_FIELDS = [
  { kunci: "nama", label: "Nama" },
  { kunci: "tgl_lahir", label: "Tanggal lahir" },
  { kunci: "jenis_kelamin", label: "Jenis kelamin" },
  { kunci: "nik", label: "NIK" },
  { kunci: "no_kartu_bpjs", label: "No. kartu BPJS" },
];

function normal(field, v) {
  const teks = String(v ?? "").trim();
  if (field === "tgl_lahir") return teks.slice(0, 10);
  if (field === "jenis_kelamin") return teks.toUpperCase().slice(0, 1);
  if (field === "nik" || field === "no_kartu_bpjs") return teks.replace(/\D/g, "");
  return teks.toUpperCase().replace(/\s+/g, " ");
}

/** Bandingkan nilai pasien dengan nilai PCare untuk satu field. */
export function samaPcare(field, a, b) {
  return normal(field, a) === normal(field, b);
}

/** Tampilan nilai field (JK lengkap, tanggal tetap ISO agar seragam). */
export function tampilPcare(field, v) {
  const teks = String(v ?? "").trim();
  if (!teks) return "";
  if (field === "jenis_kelamin") {
    return teks.toUpperCase().slice(0, 1) === "L" ? "Laki-laki" : "Perempuan";
  }
  return teks;
}