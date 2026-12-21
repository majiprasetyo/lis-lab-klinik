// Dasbor operasional Beranda: definisi kartu antrean harian per tahap alur + hitungannya.
import {
  canAksesWorklist,
  canHandleSpecimen,
  canKonsul,
  canLihatKasir,
  canRegister,
  canSerahHasil,
  canValidasiHasil,
  isAdmin,
} from "@/lib/roles";

/** Status order yang masih berjalan (belum selesai/diserahkan/batal). */
export const STATUS_TERBUKA = [
  "menunggu_konsul",
  "terdaftar",
  "menunggu_bayar",
  "sampling",
  "diterima",
  "diperiksa",
  "perlu_sampel_ulang",
];

/** Status order yang mungkin masih punya spesimen menunggu sampling (selaras DaftarMenungguSampling). */
export const STATUS_ANTRE_SAMPLING = [
  "terdaftar",
  "menunggu_bayar",
  "sampling",
  "perlu_sampel_ulang",
];

const BAYAR_OK = ["lunas", "dibebaskan", "ditagihkan"];

/**
 * Kartu tahap alur, berurutan sesuai perjalanan pasien.
 * `boleh(user)` menentukan peran yang melihat kartu; pimpinan, mutu & admin melihat semuanya.
 */
export const KARTU_ALUR = [
  {
    key: "antreanLoket",
    label: "Antrean loket",
    hint: "Nomor menunggu dipanggil",
    to: "/antrean",
    boleh: canRegister,
  },
  {
    key: "konsul",
    label: "Menunggu konsul",
    hint: "Konsultasi dokter (APS)",
    to: "/konsul",
    boleh: canKonsul,
    sembunyiBilaNol: true,
  },
  {
    key: "bayar",
    label: "Menunggu bayar",
    hint: "Tagihan belum diproses kasir",
    to: "/kasir",
    boleh: canLihatKasir,
  },
  {
    key: "sampling",
    label: "Menunggu sampling",
    hint: "Siap diambil (lunas / CITO)",
    to: "/sampling",
    boleh: canHandleSpecimen,
  },
  {
    key: "periksa",
    label: "Dalam pemeriksaan",
    hint: "Sampel diterima, hasil belum lengkap",
    to: "/worklist",
    boleh: canAksesWorklist,
  },
  {
    key: "validasi",
    label: "Menunggu validasi",
    hint: "Order dengan hasil terverifikasi",
    to: "/validasi",
    boleh: (u) => canValidasiHasil(u) || canAksesWorklist(u),
  },
  {
    key: "serah",
    label: "Siap diserahkan",
    hint: "Hasil selesai, belum diserahkan",
    to: "/serah-hasil",
    boleh: canSerahHasil,
  },
];

/** Pemetaan rute menu → kunci angka antrean (dipakai badge Sidebar & pencarian cepat). */
export const BADGE_RUTE = Object.fromEntries(
  KARTU_ALUR.map((k) => [k.to, k.key]),
);

/** Nilai badge antrean untuk sebuah rute (0 bila tidak punya badge / belum dimuat). */
export function badgeUntukRute(to, angka) {
  const key = BADGE_RUTE[to];
  if (!key || !angka) return 0;
  return Number(angka[key]) || 0;
}

/** Pimpinan, mutu, dan admin memantau seluruh alur. */
export function lihatSemuaAlur(user) {
  return isAdmin(user) || ["pimpinan", "mutu"].includes(user?.lab_role);
}

/** Kartu yang relevan untuk peran pengguna (kosong → tampilkan semua sebagai cadangan). */
export function kartuUntukPeran(user, angka = {}) {
  const semua = lihatSemuaAlur(user);
  const pilih = KARTU_ALUR.filter((k) => semua || k.boleh(user));
  const daftar = pilih.length ? pilih : KARTU_ALUR;
  return daftar.filter((k) => !(k.sembunyiBilaNol && !angka[k.key]));
}

/**
 * Hitung angka antrean dari data mentah.
 * @param {object} p
 * @param {Array} p.ordersTerbuka order berstatus STATUS_TERBUKA
 * @param {Array} p.ordersHariIni order bertanggal hari ini (bukan batal)
 * @param {Array} p.ordersSelesai order berstatus "selesai"
 * @param {Array} p.spesimenMenunggu spesimen berstatus "menunggu_sampling"
 * @param {Array} p.hasilDiverifikasi hasil berstatus "diverifikasi"
 * @param {Array} p.antreanLoket nomor antrean hari ini berstatus menunggu/dipanggil
 */
export function hitungAntrean({
  ordersTerbuka = [],
  ordersHariIni = [],
  ordersSelesai = [],
  spesimenMenunggu = [],
  hasilDiverifikasi = [],
  antreanLoket = [],
} = {}) {
  const adaSpesimen = new Set(
    spesimenMenunggu.map((s) => s.order_id).filter(Boolean),
  );
  const antreSampling = ordersTerbuka.filter(
    (o) =>
      STATUS_ANTRE_SAMPLING.includes(o.status) &&
      adaSpesimen.has(o.id) &&
      !o.sampling_ditolak,
  );
  const siapSampling = antreSampling.filter(
    (o) => BAYAR_OK.includes(o.status_bayar) || o.prioritas === "cito",
  );
  const orderValidasi = new Set(
    hasilDiverifikasi.map((h) => h.order_id).filter(Boolean),
  );
  const selesaiHariIni = ordersHariIni.filter((o) =>
    ["selesai", "diserahkan"].includes(o.status),
  ).length;

  return {
    antreanLoket: antreanLoket.filter((a) => a.status === "menunggu").length,
    konsul: ordersTerbuka.filter((o) => o.status === "menunggu_konsul").length,
    bayar: ordersTerbuka.filter((o) => o.status === "menunggu_bayar").length,
    sampling: siapSampling.length,
    samplingBelumBayar: antreSampling.length - siapSampling.length,
    periksa: ordersTerbuka.filter((o) =>
      ["diterima", "diperiksa"].includes(o.status),
    ).length,
    validasi: orderValidasi.size,
    serah: ordersSelesai.length,
    cito: ordersTerbuka.filter((o) => o.prioritas === "cito").length,
    sampelUlang: ordersTerbuka.filter((o) => o.status === "perlu_sampel_ulang")
      .length,
    orderHariIni: ordersHariIni.length,
    selesaiHariIni,
  };
}

/** Sapaan sesuai jam WIB. */
export function sapaanWaktu(date = new Date()) {
  const jam = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(date),
  );
  if (jam < 11) return "Selamat pagi";
  if (jam < 15) return "Selamat siang";
  if (jam < 18) return "Selamat sore";
  return "Selamat malam";
}
