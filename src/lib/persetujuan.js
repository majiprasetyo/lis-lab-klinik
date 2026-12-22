// Persetujuan tindakan (informed consent) pengambilan spesimen: jenis tindakan, poin penjelasan
// wajib, dan teks pernyataan yang dibaca & ditandatangani pasien. Teks ini juga disimpan
// (snapshot) pada setiap Consent sebagai bukti isi yang disetujui saat itu.
import { infoTabung } from "@/lib/order-of-draw";

export const JENIS_TINDAKAN = [
  {
    kode: "darah_vena",
    label: "Pengambilan darah vena",
    tujuan: "mengambil sampel darah untuk pemeriksaan laboratorium yang diminta",
    prosedur:
      "lengan diikat (torniket), kulit dibersihkan dengan alkohol, lalu jarum steril sekali pakai ditusukkan ke pembuluh darah vena dan darah ditampung dalam tabung",
    risiko:
      "nyeri ringan saat penusukan, memar atau hematoma (benjolan darah di bawah kulit), pusing atau pingsan, dan—jarang—infeksi pada bekas tusukan; kadang perlu penusukan ulang",
    wajib_tertulis: true,
  },
  {
    kode: "darah_kapiler",
    label: "Pengambilan darah kapiler (tusuk jari/tumit)",
    tujuan: "mengambil sedikit darah untuk pemeriksaan laboratorium yang diminta",
    prosedur:
      "ujung jari (atau tumit pada bayi) dibersihkan dengan alkohol lalu ditusuk dengan lanset steril sekali pakai",
    risiko: "nyeri ringan, memar kecil, dan—jarang—infeksi pada bekas tusukan",
    wajib_tertulis: true,
  },
  {
    kode: "swab",
    label: "Pengambilan swab (usap)",
    tujuan: "mengambil sampel usap untuk pemeriksaan laboratorium yang diminta",
    prosedur:
      "lidi kapas steril diusapkan pada bagian tubuh yang diperiksa (mis. hidung, tenggorok, atau luka)",
    risiko: "rasa tidak nyaman, bersin, mual/ingin muntah, atau mimisan ringan",
    wajib_tertulis: true,
  },
  {
    kode: "kerokan_kulit",
    label: "Sayatan/kerokan jaringan kulit (slit skin smear)",
    tujuan:
      "mengambil cairan jaringan kulit untuk pemeriksaan mikroskopis yang diminta (mis. BTA kusta/Morbus Hansen)",
    prosedur:
      "kulit pada lokasi yang ditentukan (mis. cuping telinga atau bercak kulit) dibersihkan dengan alkohol, dijepit hingga pucat, lalu disayat kecil dan dangkal dengan skalpel steril sekali pakai; cairan jaringan dioleskan ke kaca objek, kemudian bekas sayatan ditekan dengan kasa steril",
    risiko:
      "nyeri ringan, perdarahan kecil, bekas sayatan kecil, dan—jarang—infeksi pada bekas sayatan",
    wajib_tertulis: true,
  },
  {
    kode: "mandiri",
    label: "Penampungan urine/feses mandiri",
    tujuan: "mengumpulkan sampel urine atau feses untuk pemeriksaan laboratorium",
    prosedur: "pasien menampung sendiri sampel ke dalam wadah steril sesuai petunjuk petugas",
    risiko: "tidak ada risiko tindakan; sampel ditampung sendiri oleh pasien",
    wajib_tertulis: false,
  },
];

export const POIN_PENJELASAN = [
  { kode: "tujuan", label: "Tujuan tindakan" },
  { kode: "prosedur", label: "Prosedur / cara pengambilan" },
  { kode: "risiko", label: "Risiko yang mungkin terjadi" },
  { kode: "hak_menolak", label: "Hak pasien untuk menolak" },
];

export const HUBUNGAN = [
  "Pasien sendiri",
  "Orang tua/wali",
  "Suami/Istri",
  "Anak",
  "Saudara",
  "Lainnya",
];

export function infoTindakan(kode) {
  return JENIS_TINDAKAN.find((j) => j.kode === kode) || JENIS_TINDAKAN[0];
}

/** Golongkan satu jenis spesimen ke jenis tindakan pengambilan. */
export function tindakanSpesimen(jenis) {
  const teks = String(jenis || "");
  if (/swab|usap/i.test(teks)) return "swab";
  // "Apus kulit" / kerokan jaringan kulit (mis. Morbus Hansen) — tindakan sayatan, bukan darah vena.
  if (/kerokan|sayatan|slit|kulit|cuping/i.test(teks)) return "kerokan_kulit";
  if (/kapiler|tusuk jari/i.test(teks)) return "darah_kapiler";
  if (infoTabung(teks).kunci !== "lain") return "darah_vena";
  if (/urin|feses|tinja|faeces|sputum|dahak|sperma|semen/i.test(teks)) return "mandiri";
  return "darah_vena";
}

/** Tindakan yang dibutuhkan semua spesimen order (urut sesuai daftar JENIS_TINDAKAN). */
export function tindakanOrder(specimens) {
  const set = new Set((specimens || []).map((s) => tindakanSpesimen(s.jenis_spesimen)));
  return JENIS_TINDAKAN.filter((j) => set.has(j.kode)).map((j) => j.kode);
}

/**
 * Apakah persetujuan untuk tindakan `kodeSumber` mencakup semua tindakan invasif order ini
 * (dipakai saat memakai ulang persetujuan order lain pada kunjungan yang sama).
 * Order tanpa spesimen tidak dapat memakai ulang: tindakannya belum diketahui.
 */
export function persetujuanMencakup(kodeSumber, specimens) {
  const kode = tindakanOrder(specimens);
  if (!kode.length || !kodeSumber) return false;
  const invasif = kode.filter((k) => infoTindakan(k).wajib_tertulis);
  if (!invasif.length) return true;
  return invasif.every((k) => k === kodeSumber);
}

/** Persetujuan tertulis wajib bila ada satu saja tindakan invasif (bukan penampungan mandiri). */
export function persetujuanWajib(specimens) {
  const kode = tindakanOrder(specimens);
  if (!kode.length) return true;
  return kode.some((k) => infoTindakan(k).wajib_tertulis);
}

/** Umur dalam tahun penuh dari tanggal lahir (YYYY-MM-DD); null bila tidak diketahui. */
export function umurTahun(tglLahir, sekarang = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tglLahir || ""));
  if (!m) return null;
  const [, y, bln, h] = m.map(Number);
  let umur = sekarang.getFullYear() - y;
  const belum =
    sekarang.getMonth() + 1 < bln || (sekarang.getMonth() + 1 === bln && sekarang.getDate() < h);
  if (belum) umur -= 1;
  return umur;
}

/**
 * Teks pernyataan yang dibaca pasien di atas kotak tanda tangan.
 * `menolak`: versi penolakan tindakan.
 */
export function teksPernyataan({ kode, menolak = false, wali = false } = {}) {
  const t = infoTindakan(kode);
  const subjek = wali ? "pasien yang saya wakili" : "saya";
  const paragraf = [
    `Tindakan: ${t.label}.`,
    `Tujuan: ${t.tujuan}.`,
    `Prosedur: ${t.prosedur}.`,
    `Risiko yang mungkin terjadi: ${t.risiko}.`,
    "Pasien berhak menolak tindakan ini. Penolakan tidak mengurangi hak pasien atas pelayanan lain, tetapi pemeriksaan yang memerlukan sampel tersebut tidak dapat dilakukan.",
  ];
  const penutup = menolak
    ? `Saya telah mendapat penjelasan di atas dan dengan sadar MENOLAK dilakukannya tindakan tersebut terhadap ${subjek}, serta memahami akibat penolakan ini.`
    : `Saya telah mendapat penjelasan di atas, telah diberi kesempatan bertanya, dan MENYETUJUI dilakukannya tindakan tersebut terhadap ${subjek}.`;
  return [...paragraf, penutup];
}
