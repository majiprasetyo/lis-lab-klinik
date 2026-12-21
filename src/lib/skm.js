// Instrumen & rumus pengolahan Survei Kepuasan Masyarakat (SKM)
// mengacu pada Permenpan RB Nomor 14 Tahun 2017.

/** 9 Unsur SKM beserta redaksi pertanyaan & skala 1–4 sesuai Lampiran I & III. */
export const UNSUR_SKM = [
  {
    key: "u1",
    kode: "U1",
    nama: "Persyaratan",
    pertanyaan:
      "Bagaimana pendapat Saudara tentang kesesuaian persyaratan pelayanan dengan jenis pelayanannya?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak sesuai" },
      { nilai: 2, huruf: "b", label: "Kurang sesuai" },
      { nilai: 3, huruf: "c", label: "Sesuai" },
      { nilai: 4, huruf: "d", label: "Sangat sesuai" },
    ],
  },
  {
    key: "u2",
    kode: "U2",
    nama: "Sistem, Mekanisme, dan Prosedur",
    pertanyaan:
      "Bagaimana pemahaman Saudara tentang kemudahan prosedur pelayanan di unit ini?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak mudah" },
      { nilai: 2, huruf: "b", label: "Kurang mudah" },
      { nilai: 3, huruf: "c", label: "Mudah" },
      { nilai: 4, huruf: "d", label: "Sangat mudah" },
    ],
  },
  {
    key: "u3",
    kode: "U3",
    nama: "Waktu Penyelesaian",
    pertanyaan:
      "Bagaimana pendapat Saudara tentang kecepatan waktu dalam memberikan pelayanan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak cepat" },
      { nilai: 2, huruf: "b", label: "Kurang cepat" },
      { nilai: 3, huruf: "c", label: "Cepat" },
      { nilai: 4, huruf: "d", label: "Sangat cepat" },
    ],
  },
  {
    key: "u4",
    kode: "U4",
    nama: "Biaya/Tarif",
    pertanyaan: "Bagaimana pendapat Saudara tentang kewajaran biaya/tarif dalam pelayanan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Sangat mahal" },
      { nilai: 2, huruf: "b", label: "Cukup mahal" },
      { nilai: 3, huruf: "c", label: "Murah" },
      { nilai: 4, huruf: "d", label: "Gratis" },
    ],
  },
  {
    key: "u5",
    kode: "U5",
    nama: "Produk Spesifikasi Jenis Pelayanan",
    pertanyaan:
      "Bagaimana pendapat Saudara tentang kesesuaian produk pelayanan antara yang tercantum dalam standar pelayanan dengan hasil yang diberikan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak sesuai" },
      { nilai: 2, huruf: "b", label: "Kurang sesuai" },
      { nilai: 3, huruf: "c", label: "Sesuai" },
      { nilai: 4, huruf: "d", label: "Sangat sesuai" },
    ],
  },
  {
    key: "u6",
    kode: "U6",
    nama: "Kompetensi Pelaksana",
    pertanyaan:
      "Bagaimana pendapat Saudara tentang kompetensi/kemampuan petugas dalam pelayanan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak kompeten" },
      { nilai: 2, huruf: "b", label: "Kurang kompeten" },
      { nilai: 3, huruf: "c", label: "Kompeten" },
      { nilai: 4, huruf: "d", label: "Sangat kompeten" },
    ],
  },
  {
    key: "u7",
    kode: "U7",
    nama: "Perilaku Pelaksana",
    pertanyaan:
      "Bagaimana pendapat Saudara perilaku petugas dalam pelayanan terkait kesopanan dan keramahan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak sopan dan ramah" },
      { nilai: 2, huruf: "b", label: "Kurang sopan dan ramah" },
      { nilai: 3, huruf: "c", label: "Sopan dan ramah" },
      { nilai: 4, huruf: "d", label: "Sangat sopan dan ramah" },
    ],
  },
  {
    key: "u8",
    kode: "U8",
    nama: "Penanganan Pengaduan, Saran dan Masukan",
    pertanyaan:
      "Bagaimana pendapat Saudara tentang penanganan pengaduan pengguna layanan?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Tidak ada" },
      { nilai: 2, huruf: "b", label: "Ada tetapi tidak berfungsi" },
      { nilai: 3, huruf: "c", label: "Berfungsi kurang maksimal" },
      { nilai: 4, huruf: "d", label: "Dikelola dengan baik" },
    ],
  },
  {
    key: "u9",
    kode: "U9",
    nama: "Sarana dan Prasarana",
    pertanyaan: "Bagaimana pendapat Saudara tentang kualitas sarana dan prasarana?",
    opsi: [
      { nilai: 1, huruf: "a", label: "Buruk" },
      { nilai: 2, huruf: "b", label: "Cukup" },
      { nilai: 3, huruf: "c", label: "Baik" },
      { nilai: 4, huruf: "d", label: "Sangat Baik" },
    ],
  },
];

export const PENDIDIKAN_SKM = ["SD", "SMP", "SMA", "DIII", "S1", "S2", "S3"];

export const PEKERJAAN_SKM = [
  { value: "PNS", label: "PNS" },
  { value: "TNI", label: "TNI" },
  { value: "POLRI", label: "POLRI" },
  { value: "SWASTA", label: "Swasta" },
  { value: "WIRAUSAHA", label: "Wirausaha" },
  { value: "LAINNYA", label: "Lainnya" },
];

export const SUMBER_SKM = {
  wa: "WhatsApp Serah Hasil",
  verifikasi: "QR Verifikasi",
  kiosk: "Kiosk Loket",
  qr_umum: "QR / Tautan Umum",
};

/**
 * Daftar resmi Unit/Ruangan pada form Kepuasan Pasien portal Mutu Fasyankes Kemenkes
 * (https://mutufasyankes.kemkes.go.id/survei_kepuasan/form_survei_kepuasan — UPTD Labkes Purwakarta).
 */
export const UNIT_MUTUFASYANKES = [
  "LABORATORIUM KLINIK",
  "LAB PATOLOGI KLINIK",
  "LAB IMUNOLOGI SEROLOGI",
  "LAB MIKRO KLINIK",
  "LAB MIKROBIOLOGI KESMAS",
  "LAB PCR",
  "LAB KIMIA KESMAS",
  "ANTIGEN",
  "PENDAFTARAN",
  "PENGAMBILAN SPESIMEN",
  "LABORATORIUM KESEHATAN MASYARAKAT",
];

/** Petakan teks `jenis_layanan` SKM LIS ke unit bawaan Mutu Fasyankes Kemenkes. */
export function petakanUnitMutuFasyankes(jenisLayanan = "") {
  const s = String(jenisLayanan || "").toUpperCase();
  if (s.includes("PATOLOGI")) return "LAB PATOLOGI KLINIK";
  if (s.includes("IMUNOLOGI") || s.includes("SEROLOGI")) return "LAB IMUNOLOGI SEROLOGI";
  if (s.includes("MIKROBIOLOGI") && s.includes("KESMAS")) return "LAB MIKROBIOLOGI KESMAS";
  if (s.includes("MIKRO")) return "LAB MIKRO KLINIK";
  if (s.includes("PCR") || s.includes("MOLEKULER")) return "LAB PCR";
  if (s.includes("KIMIA") && s.includes("KESMAS")) return "LAB KIMIA KESMAS";
  if (s.includes("ANTIGEN")) return "ANTIGEN";
  if (s.includes("KESMAS") || s.includes("KESEHATAN MASYARAKAT")) {
    return "LABORATORIUM KESEHATAN MASYARAKAT";
  }
  if (s.includes("SAMPLING") || s.includes("SPESIMEN")) return "PENGAMBILAN SPESIMEN";
  if (s.includes("PENDAFTARAN") || s.includes("LOKET")) return "PENDAFTARAN";
  return "LABORATORIUM KLINIK";
}

/** Ringkasan status sinkronisasi responden SKM ke Mutu Fasyankes Kemenkes. */
export function ringkasSinkronMutuFasyankes(rows = []) {
  let sudah = 0;
  let belum = 0;
  let terakhir = "";
  for (const r of rows) {
    if (r?.mutufasyankes_synced_at) {
      sudah += 1;
      if (!terakhir || String(r.mutufasyankes_synced_at) > terakhir) {
        terakhir = String(r.mutufasyankes_synced_at);
      }
    } else {
      belum += 1;
    }
  }
  return { total: rows.length, sudah, belum, terakhir };
}

/**
 * Tabel 1 Sampel Morgan dan Krejcie (Lampiran II Permenpan RB No. 14 Tahun 2017).
 * Pasangan [Populasi N, Sampel minimal n].
 */
export const TABEL_MORGAN_KREJCIE = [
  [10, 10],
  [15, 14],
  [20, 19],
  [25, 24],
  [30, 28],
  [35, 32],
  [40, 36],
  [45, 40],
  [50, 44],
  [55, 48],
  [60, 52],
  [65, 56],
  [70, 59],
  [75, 63],
  [80, 66],
  [85, 70],
  [90, 73],
  [95, 76],
  [100, 80],
  [110, 86],
  [120, 92],
  [130, 97],
  [140, 103],
  [150, 108],
  [160, 113],
  [170, 118],
  [180, 123],
  [190, 127],
  [200, 132],
  [210, 136],
  [220, 140],
  [230, 144],
  [240, 148],
  [250, 152],
  [260, 155],
  [270, 159],
  [280, 162],
  [290, 165],
  [300, 169],
  [320, 175],
  [340, 181],
  [360, 186],
  [380, 191],
  [400, 196],
  [420, 201],
  [440, 205],
  [460, 210],
  [480, 214],
  [500, 217],
  [550, 226],
  [600, 234],
  [650, 242],
  [700, 248],
  [750, 254],
  [800, 260],
  [850, 265],
  [900, 269],
  [950, 274],
  [1000, 278],
  [1100, 285],
  [1200, 291],
  [1300, 297],
  [1400, 302],
  [1500, 306],
  [1600, 310],
  [1700, 313],
  [1800, 317],
  [1900, 320],
  [2000, 322],
  [2200, 327],
  [2400, 331],
  [2600, 335],
  [2800, 338],
  [3000, 341],
  [3500, 346],
  [4000, 351],
  [4500, 354],
  [5000, 357],
  [6000, 361],
  [7000, 364],
  [8000, 367],
  [9000, 368],
  [10000, 370],
  [15000, 375],
  [20000, 377],
  [30000, 379],
  [40000, 380],
  [50000, 381],
  [75000, 382],
  [1000000, 384],
];

/** Jumlah sampel minimal menurut Tabel Morgan & Krejcie (Lampiran II) untuk populasi N. */
export function targetSampelMorganKrejcie(populasi) {
  const n = Math.max(0, Math.round(Number(populasi) || 0));
  if (n <= 0) return 0;
  if (n <= 10) return n;
  for (const [batasN, sampel] of TABEL_MORGAN_KREJCIE) {
    if (n <= batasN) return sampel;
  }
  return 384;
}

/**
 * Tabel II Permenpan RB No. 14 Tahun 2017:
 * Konversi Nilai Interval Konversi (NIK = 25,00–100,00) ke Mutu Pelayanan & Kinerja Unit.
 */
export function mutuPelayanan(ikm) {
  const nilai = Number(ikm);
  if (!Number.isFinite(nilai) || nilai <= 0) {
    return { mutu: "—", kinerja: "Belum ada data", tone: "gray" };
  }
  if (nilai >= 88.31) return { mutu: "A", kinerja: "Sangat Baik", tone: "green" };
  if (nilai >= 76.61) return { mutu: "B", kinerja: "Baik", tone: "blue" };
  if (nilai >= 65.0) return { mutu: "C", kinerja: "Kurang Baik", tone: "yellow" };
  return { mutu: "D", kinerja: "Tidak Baik", tone: "red" };
}

/** Hitung usia bulat (tahun) dari tanggal lahir YYYY-MM-DD. */
export function hitungUsiaTahun(tglLahir, acuan = new Date()) {
  if (!tglLahir) return null;
  const m = String(tglLahir).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const tahun = Number(m[1]);
  const bulan = Number(m[2]) - 1;
  const hari = Number(m[3]);
  let usia = acuan.getFullYear() - tahun;
  const belumUltah =
    acuan.getMonth() < bulan || (acuan.getMonth() === bulan && acuan.getDate() < hari);
  if (belumUltah) usia -= 1;
  return usia >= 0 && usia <= 120 ? usia : null;
}

function kelompokUsia(usia) {
  const u = Number(usia);
  if (!Number.isFinite(u) || u <= 0) return "Tidak diisi";
  if (u < 20) return "< 20 th";
  if (u <= 30) return "20–30 th";
  if (u <= 40) return "31–40 th";
  if (u <= 50) return "41–50 th";
  if (u <= 60) return "51–60 th";
  return "> 60 th";
}

/**
 * Olah daftar SkmResponse menjadi rekap resmi Permenpan RB No. 14 Tahun 2017:
 * - NRR per unsur, NRR tertimbang (× 1/9), Nilai Indeks (X), Nilai IKM (X × 25), Mutu (A/B/C/D)
 * - Urutan prioritas unsur terendah untuk Rencana Tindak Lanjut
 * - Profil responden (jenis kelamin, pendidikan, pekerjaan, usia, sumber)
 */
export function hitungSkm(rows = []) {
  const jumlah = rows.length;
  const bobot = 1 / UNSUR_SKM.length;

  const unsur = UNSUR_SKM.map((u) => {
    let totalNilai = 0;
    let terisi = 0;
    for (const r of rows) {
      const v = Number(r?.[u.key]);
      if (v >= 1 && v <= 4) {
        totalNilai += v;
        terisi += 1;
      }
    }
    const nrr = terisi ? totalNilai / terisi : 0;
    const nrrTertimbang = nrr * bobot;
    const konversi = nrr * 25;
    return {
      ...u,
      terisi,
      totalNilai,
      nrr,
      nrrTertimbang,
      konversi,
      mutu: terisi ? mutuPelayanan(konversi) : mutuPelayanan(0),
    };
  });

  const nilaiIndeks = jumlah
    ? unsur.reduce((acc, u) => acc + u.nrrTertimbang, 0)
    : 0;
  const nilaiIkm = nilaiIndeks * 25;
  const mutu = jumlah ? mutuPelayanan(nilaiIkm) : mutuPelayanan(0);

  const prioritas = [...unsur]
    .filter((u) => u.terisi > 0)
    .sort((a, b) => a.nrr - b.nrr);

  const kelamin = { L: 0, P: 0, kosong: 0 };
  const pendidikan = Object.fromEntries(PENDIDIKAN_SKM.map((p) => [p, 0]));
  const pekerjaan = Object.fromEntries(PEKERJAAN_SKM.map((p) => [p.value, 0]));
  const usia = {};
  const sumber = {};

  for (const r of rows) {
    if (r.jenis_kelamin === "L") kelamin.L += 1;
    else if (r.jenis_kelamin === "P") kelamin.P += 1;
    else kelamin.kosong += 1;

    if (r.pendidikan && Object.hasOwn(pendidikan, r.pendidikan)) {
      pendidikan[r.pendidikan] += 1;
    }
    if (r.pekerjaan && Object.hasOwn(pekerjaan, r.pekerjaan)) {
      pekerjaan[r.pekerjaan] += 1;
    }
    const ku = kelompokUsia(r.usia);
    usia[ku] = (usia[ku] || 0) + 1;

    const sb = r.sumber || "qr_umum";
    sumber[sb] = (sumber[sb] || 0) + 1;
  }

  return {
    jumlah,
    bobot,
    unsur,
    nilaiIndeks,
    nilaiIkm,
    mutu,
    prioritas,
    profil: { kelamin, pendidikan, pekerjaan, usia, sumber },
  };
}

/** Normalisasi nomor HP Indonesia ke format internasional untuk wa.me (tanpa tanda +). */
export function formatNomorWa(noHp) {
  const digits = String(noHp || "").replace(/\D/g, "");
  if (digits.length < 9) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** Susun tautan WhatsApp berisi ajakan ramah mengisi SKM. */
export function tautanWaSkm({ noHp, namaPasien, noLab, urlSkm, namaLab }) {
  const nomor = formatNomorWa(noHp);
  const sapa = namaPasien ? `Yth. Bapak/Ibu ${namaPasien}` : "Yth. Bapak/Ibu";
  const unit = namaLab || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta";
  const teks =
    `${sapa},\n\n` +
    `Terima kasih telah menggunakan layanan ${unit}` +
    `${noLab ? ` (No. Lab: ${noLab})` : ""}.\n\n` +
    `Mohon kesediaannya meluangkan waktu ±30 detik untuk mengisi Survei Kepuasan Masyarakat (SKM) demi peningkatan mutu layanan kami:\n` +
    `${urlSkm}\n\n` +
    `Terima kasih atas partisipasi Anda.`;
  const q = encodeURIComponent(teks);
  return nomor ? `https://wa.me/${nomor}?text=${q}` : `https://wa.me/?text=${q}`;
}
