// Urutan pengambilan tabung darah (order of draw, CLSI GP41) dan warna tutupnya.
// Tabung beraditif diambil belakangan agar aditif tidak terbawa ke tabung berikutnya.
// Spesimen non-darah (urine, sputum, feses, swab) tidak terikat urutan — ditaruh paling akhir.

export const TABUNG = [
  {
    kunci: "kultur",
    pola: /kultur darah|blood culture/i,
    label: "Botol kultur darah",
    warna: "Botol kultur",
    hex: "#facc15",
    urut: 1,
  },
  {
    kunci: "sitrat",
    pola: /sitrat|citrat|citrate|koagulasi|\bpt\b|aptt/i,
    label: "Sitrat",
    warna: "Biru muda",
    hex: "#38bdf8",
    urut: 2,
  },
  {
    kunci: "serum",
    pola: /serum|clot|\bsst\b|gel/i,
    label: "Serum",
    warna: "Merah / kuning",
    hex: "#ef4444",
    urut: 3,
  },
  {
    kunci: "heparin",
    pola: /heparin|plasma heparin/i,
    label: "Heparin",
    warna: "Hijau",
    hex: "#22c55e",
    urut: 4,
  },
  {
    kunci: "edta",
    pola: /edta|darah lengkap|whole blood/i,
    label: "EDTA",
    warna: "Ungu",
    hex: "#a855f7",
    urut: 5,
  },
  {
    kunci: "fluorida",
    pola: /fluor|naf\b|oksalat/i,
    label: "Fluorida",
    warna: "Abu-abu",
    hex: "#9ca3af",
    urut: 6,
  },
  {
    kunci: "darah",
    pola: /darah|blood/i,
    label: "Darah (jenis tabung belum ditentukan)",
    warna: "Cek master",
    hex: "#cbd5e1",
    urut: 7,
  },
];

const NON_DARAH = { kunci: "lain", label: "Wadah non-darah", warna: "", hex: "", urut: 20 };

/**
 * Sitrat punya dua tabung yang tidak boleh tertukar karena perbandingan darah : sitratnya beda:
 * hitam (4:1) untuk LED Westergren, biru muda (9:1) untuk koagulasi (PT, APTT, dll.).
 */
const POLA_LED = /laju endap|\bled\b|\besr\b|westergren/i;
const POLA_KOAGULASI = /\bpt\b|\bptt\b|aptt|\binr\b|\btt\b|proth?rombin|tromboplastin|trombin|fibrinogen|d-?\s?dimer|koagulasi/i;

function tabungSitrat(dasar, jenis, tes) {
  const nama = tes.filter((t) => t.jenis_spesimen === jenis).map((t) => String(t.test_nama || ""));
  const led = POLA_LED.test(jenis) || /hitam/i.test(jenis) || nama.some((n) => POLA_LED.test(n));
  const koagulasi = nama.some((n) => POLA_KOAGULASI.test(n));
  if (!led) return dasar;
  return koagulasi
    ? { ...dasar, label: "Sitrat LED dan koagulasi", warna: "Hitam (LED) + biru muda", hex: "#111827" }
    : { ...dasar, label: "Sitrat LED", warna: "Hitam", hex: "#111827" };
}

/**
 * Info tabung (warna tutup & urutan) dari nama jenis spesimen. `tes` = item pemeriksaan order,
 * dipakai membedakan tabung sitrat LED dan koagulasi.
 */
export function infoTabung(jenis, tes = []) {
  const teks = String(jenis || "");
  const t = TABUNG.find((x) => x.pola.test(teks)) || NON_DARAH;
  return t.kunci === "sitrat" ? tabungSitrat(t, teks, tes) : t;
}

/** Urutkan spesimen sesuai order of draw; jenis yang sama tetap urut dibuat. */
export function urutOrderOfDraw(a, b) {
  const ua = infoTabung(a.jenis_spesimen).urut;
  const ub = infoTabung(b.jenis_spesimen).urut;
  if (ua !== ub) return ua - ub;
  return String(a.created_date || "").localeCompare(String(b.created_date || ""));
}

/** Pemeriksaan yang butuh puasa (glukosa puasa, profil lipid, dll.). */
const POLA_PUASA =
  /puasa|\bgdp\b|trigliserid|kolesterol|\bhdl\b|\bldl\b|lipid|insulin|glukosa 2 jam|ttgo/i;

export function perluPuasa(namaTes = []) {
  return namaTes.some((n) => POLA_PUASA.test(String(n || "")));
}
