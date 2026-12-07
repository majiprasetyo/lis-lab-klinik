export const LOKASI_SUHU_AWAL = [
  { nama: "Kulkas Reagen 1", suhu_min: 2, suhu_max: 8, kelembaban_min: null, kelembaban_max: null },
  { nama: "Freezer", suhu_min: -25, suhu_max: -15, kelembaban_min: null, kelembaban_max: null },
  { nama: "Ruang Lab", suhu_min: 18, suhu_max: 26, kelembaban_min: 30, kelembaban_max: 70 },
  {
    nama: "Ruang Penyimpanan Spesimen",
    suhu_min: 15,
    suhu_max: 25,
    kelembaban_min: null,
    kelembaban_max: null,
  },
];

export function lokasiSuhu(setting) {
  const list = Array.isArray(setting?.lokasi_suhu) ? setting.lokasi_suhu : [];
  const bersih = list
    .map((l) => ({
      nama: String(l.nama || "").trim(),
      suhu_min: l.suhu_min ?? null,
      suhu_max: l.suhu_max ?? null,
      kelembaban_min: l.kelembaban_min ?? null,
      kelembaban_max: l.kelembaban_max ?? null,
    }))
    .filter((l) => l.nama);
  return bersih.length ? bersih : LOKASI_SUHU_AWAL;
}

/** Apakah pembacaan berada di luar batas lokasi. */
export function diLuarBatas(suhu, kelembaban, lokasi) {
  if (!lokasi) return false;
  const n = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
  const s = n(suhu);
  const k = n(kelembaban);
  const min = n(lokasi.suhu_min);
  const max = n(lokasi.suhu_max);
  const kMin = n(lokasi.kelembaban_min);
  const kMax = n(lokasi.kelembaban_max);
  if (s === null) return false;
  if (min !== null && s < min) return true;
  if (max !== null && s > max) return true;
  if (k !== null && kMin !== null && k < kMin) return true;
  if (k !== null && kMax !== null && k > kMax) return true;
  return false;
}

export function teksBatas(lokasi) {
  if (!lokasi) return "—";
  const n = (v) => (v === null || v === undefined || v === "" ? "—" : String(v));
  const suhu = `${n(lokasi.suhu_min)} … ${n(lokasi.suhu_max)} °C`;
  const kel =
    lokasi.kelembaban_min === null && lokasi.kelembaban_max === null
      ? ""
      : ` · ${n(lokasi.kelembaban_min)} … ${n(lokasi.kelembaban_max)} %`;
  return `${suhu}${kel}`;
}