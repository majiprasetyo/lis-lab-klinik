// Aturan hasil pemeriksaan: flag, pemilihan nilai rujukan/kritis, dan delta check.
// Dipakai server (perhitungan otoritatif) dan klien (pratinjau saat mengisi).

export const FLAG_META = {
  N: { label: "Normal", tone: "green" },
  L: { label: "Rendah", tone: "yellow" },
  H: { label: "Tinggi", tone: "yellow" },
  LL: { label: "Kritis rendah", tone: "red" },
  HH: { label: "Kritis tinggi", tone: "red" },
  kritis: { label: "Kritis", tone: "red" },
};

export function metaFlag(flag) {
  return FLAG_META[flag] || { label: flag || "—", tone: "gray" };
}

export function isKritisFlag(flag) {
  return flag === "LL" || flag === "HH" || flag === "kritis";
}

export const HASIL_STATUS = [
  { value: "diperiksa", label: "Diperiksa", tone: "yellow" },
  { value: "diverifikasi", label: "Diverifikasi", tone: "blue" },
  { value: "divalidasi", label: "Divalidasi", tone: "green" },
  { value: "direvisi", label: "Direvisi", tone: "gray" },
];

export function metaHasilStatus(status) {
  return (
    HASIL_STATUS.find((s) => s.value === status) || {
      value: status,
      label: status || "—",
      tone: "gray",
    }
  );
}

export const MEDIA_LAPOR = [
  { value: "telepon", label: "Telepon" },
  { value: "langsung", label: "Langsung / tatap muka" },
  { value: "whatsapp", label: "WhatsApp" },
];

/** Usia pasien dalam hari, dihitung terhadap tanggal acuan (default hari ini). */
export function usiaHari(tglLahir, ref = new Date()) {
  if (!tglLahir) return null;
  const l = String(tglLahir).slice(0, 10).split("-").map(Number);
  if (l.length !== 3 || l.some((n) => !Number.isFinite(n))) return null;
  const d = ref instanceof Date ? ref : new Date(ref);
  const f = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
  const [y, m, dd] = f.split("-").map(Number);
  const hari = Math.round((Date.UTC(y, m - 1, dd) - Date.UTC(l[0], l[1] - 1, l[2])) / 86400000);
  return hari >= 0 ? hari : null;
}

export function cocokUsia(baris, usia) {
  if (usia === null || usia === undefined) return true;
  const min = baris?.umur_min_hari ?? 0;
  const max = baris?.umur_max_hari ?? Number.MAX_SAFE_INTEGER;
  return usia >= min && usia <= max;
}

function rentang(baris) {
  const min = baris?.umur_min_hari ?? 0;
  const max = baris?.umur_max_hari ?? Number.MAX_SAFE_INTEGER;
  return max - min;
}

function tersempit(daftar) {
  return [...daftar].sort((a, b) => rentang(a) - rentang(b))[0] || null;
}

/**
 * Pilih baris nilai rujukan yang cocok: jenis kelamin pasien lebih diutamakan,
 * lalu baris "semua"; dalam kelompok itu dipilih rentang usia tersempit.
 */
export function pilihRujukan(daftar = [], { jk, usiaHari: usia } = {}) {
  if (!daftar.length) return null;
  const denganUsia = daftar.filter((r) => cocokUsia(r, usia));
  const dasar = denganUsia.length ? denganUsia : daftar;
  const gender = dasar.filter((r) => r.jenis_kelamin === jk);
  if (gender.length) return tersempit(gender);
  const semua = dasar.filter((r) => !r.jenis_kelamin || r.jenis_kelamin === "semua");
  return tersempit(semua.length ? semua : dasar);
}

/** Baris nilai kritis yang cocok dengan usia pasien. */
export function pilihKritis(daftar = [], usia) {
  if (!daftar.length) return null;
  const cocok = daftar.filter((k) => cocokUsia(k, usia));
  return tersempit(cocok.length ? cocok : daftar);
}

export function teksRujukan(baris) {
  if (!baris) return "";
  if (baris.teks_rujukan) return baris.teks_rujukan;
  const satuan = baris.satuan ? ` ${baris.satuan}` : "";
  if (
    baris.nilai_bawah !== null &&
    baris.nilai_bawah !== undefined &&
    baris.nilai_atas !== null &&
    baris.nilai_atas !== undefined
  ) {
    return `${baris.nilai_bawah} – ${baris.nilai_atas}${satuan}`;
  }
  if (baris.nilai_bawah !== null && baris.nilai_bawah !== undefined)
    return `≥ ${baris.nilai_bawah}${satuan}`;
  if (baris.nilai_atas !== null && baris.nilai_atas !== undefined)
    return `≤ ${baris.nilai_atas}${satuan}`;
  return "";
}

const NEGATIF = [
  "negatif",
  "non reaktif",
  "non-reaktif",
  "tidak",
  "tidak ada",
  "normal",
  "jernih",
  "-",
];
const POSITIF = ["positif", "reaktif", "ya", "ada"];

/** Peringkat nilai kualitatif agar "+" < "++" < "+++" dapat dibandingkan. */
export function urutKualitatif(nilai) {
  const t = String(nilai ?? "")
    .trim()
    .toLowerCase();
  if (!t) return null;
  if (NEGATIF.includes(t)) return 0;
  if (["trace", "tracer", "borderline", "samar"].includes(t)) return 0.5;
  if (/^\+{1,5}$/.test(t)) return t.length;
  if (POSITIF.includes(t)) return 1;
  return null;
}

export function samaKualitatif(a, b) {
  return (
    String(a ?? "")
      .trim()
      .toLowerCase() ===
    String(b ?? "")
      .trim()
      .toLowerCase()
  );
}

/**
 * Hitung flag hasil: LL/HH untuk angka kritis, L/H untuk di luar rujukan,
 * dan "kritis" untuk kualitatif yang sama atau lebih tinggi dari nilai kritis.
 */
export function hitungFlag({ test, angka, teks, rujukan, kritis } = {}) {
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const n = angka === null || angka === undefined || angka === "" ? null : Number(angka);
  const punyaAngka = Number.isFinite(n);

  if (!kualitatif && punyaAngka) {
    if (kritis) {
      const bawah = kritis.kritis_bawah;
      const atas = kritis.kritis_atas;
      if (bawah !== null && bawah !== undefined) {
        const kena = kritis.op_bawah === "<=" ? n <= bawah : n < bawah;
        if (kena) return { flag: "LL", isKritis: true };
      }
      if (atas !== null && atas !== undefined) {
        const kena = kritis.op_atas === ">=" ? n >= atas : n > atas;
        if (kena) return { flag: "HH", isKritis: true };
      }
    }
    if (rujukan) {
      if (
        rujukan.nilai_bawah !== null &&
        rujukan.nilai_bawah !== undefined &&
        n < rujukan.nilai_bawah
      ) {
        return { flag: "L", isKritis: false };
      }
      if (
        rujukan.nilai_atas !== null &&
        rujukan.nilai_atas !== undefined &&
        n > rujukan.nilai_atas
      ) {
        return { flag: "H", isKritis: false };
      }
    }
    return { flag: "N", isKritis: false };
  }

  const t = String(teks ?? "").trim();
  if (kualitatif && t && kritis?.nilai_kualitatif) {
    const batas = urutKualitatif(kritis.nilai_kualitatif);
    const nilai = urutKualitatif(t);
    const kena =
      batas !== null && nilai !== null
        ? nilai >= batas
        : samaKualitatif(t, kritis.nilai_kualitatif);
    if (kena) return { flag: "kritis", isKritis: true };
  }

  return { flag: "N", isKritis: false };
}

/** Selisih relatif (%) hasil baru terhadap hasil sebelumnya. */
export function deltaPersen(lama, baru) {
  const a = lama === null || lama === undefined || lama === "" ? null : Number(lama);
  const b = baru === null || baru === undefined || baru === "" ? null : Number(baru);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === 0) return b === 0 ? 0 : 100;
  return ((b - a) / Math.abs(a)) * 100;
}

export function deltaSignifikan(persen) {
  return persen !== null && Math.abs(persen) > 50;
}

const POLA_KUALITATIF_ABNORMAL =
  /\b(positif|reaktif|keruh|abnormal|tidak normal|buta warna)\b/i;

/**
 * Apakah nilai teks kualitatif mengindikasikan hasil abnormal (meski tidak masuk nilai kritis),
 * misalnya Positif, Reaktif, Trace, +, ++, +++, Keruh, atau Abnormal.
 */
export function isKualitatifAbnormal(nilaiTeks) {
  const t = String(nilaiTeks ?? "").trim();
  if (!t) return false;
  const peringkat = urutKualitatif(t);
  if (peringkat !== null) return peringkat > 0;
  return POLA_KUALITATIF_ABNORMAL.test(t);
}

/**
 * Ringkasan hasil berstatus "diverifikasi" pada satu order untuk keputusan validasi:
 * - `kritis`: nilai kritis (`is_kritis` atau flag LL/HH/kritis)
 * - `abnormal`: flag di luar N (L/H) atau kualitatif positif/reaktif/+/keruh
 * - `delta`: perubahan >50% dibanding hasil sebelumnya pasien (delta check)
 * - `semuaNormal`: ada hasil terverifikasi dan 0 kritis, 0 abnormal, 0 delta signifikan
 */
export function ringkasValidasiOrder(items = []) {
  const target = items.filter((i) => i?.hasil?.status === "diverifikasi");
  const kritis = [];
  const abnormal = [];
  const delta = [];

  for (const it of target) {
    const h = it.hasil;
    if (h.is_kritis || isKritisFlag(h.flag)) {
      kritis.push(it);
      continue;
    }
    if ((h.flag && h.flag !== "N") || isKualitatifAbnormal(h.nilai_teks)) {
      abnormal.push(it);
      continue;
    }
    const persen = deltaPersen(it.sebelumnya?.nilai_angka, h.nilai_angka);
    if (deltaSignifikan(persen)) {
      delta.push(it);
    }
  }

  return {
    target,
    kritis,
    abnormal,
    delta,
    semuaNormal: target.length > 0 && !kritis.length && !abnormal.length && !delta.length,
  };
}

/** Nilai hasil dalam teks, sesuai tipe (angka atau kualitatif). */
export function teksHasil(hasil) {
  if (!hasil) return "—";
  const t = String(hasil.nilai_teks ?? "").trim();
  if (t) return t;
  const n = hasil.nilai_angka;
  if (n === null || n === undefined || n === "") return "—";
  return String(Number(n));
}

/** Angka hasil dengan jumlah desimal master pemeriksaan. */
export function formatNilai(nilai, desimal) {
  if (nilai === null || nilai === undefined || nilai === "") return "";
  const n = Number(nilai);
  if (!Number.isFinite(n)) return String(nilai);
  const d = Number(desimal);
  return Number.isFinite(d) ? n.toFixed(d) : String(n);
}

const PILIHAN = [
  {
    pola: /protein|glukosa|keton|bilirubin|darah|nitrit|leukosit|urobilinogen|eritrosit|pus/i,
    opsi: ["Negatif", "Trace", "+", "++", "+++", "++++"],
  },
  {
    pola: /widal|hbsag|anti|hiv|sifilis|vdrl|tpha|hepatitis|reaktif/i,
    opsi: ["Non Reaktif", "Reaktif"],
  },
  {
    pola: /bta|malaria|dengue|ns1|salmonella|influenza|antigen/i,
    opsi: ["Negatif", "Positif"],
  },
  {
    pola: /warna|kejernihan/i,
    opsi: ["Jernih", "Agak keruh", "Keruh"],
  },
];

/** Pilihan cepat nilai kualitatif yang relevan dengan nama pemeriksaan. */
export function pilihanCepat(test) {
  const nama = `${test?.nama || ""} ${test?.kode || ""}`;
  // Pemeriksaan langsung (tensi, fisik, Ishihara) bukan hasil reaksi: tanpa chip
  // Negatif/Positif — "Tekanan darah" pun jangan dicocokkan dengan pola "darah" urin.
  if (/tanpa spesimen|pemeriksaan langsung/i.test(String(test?.jenis_spesimen || ""))) return [];
  const cocok = PILIHAN.find((p) => p.pola.test(nama));
  if (cocok) return cocok.opsi;
  return ["Negatif", "Positif", "+", "++", "+++"];
}

/** Hasil di luar batas linearitas alat wajib disertai catatan (mis. pengenceran). */
export function diLuarLinearitas(test, angka) {
  if (!test || angka === null || angka === undefined || angka === "") return false;
  const n = Number(angka);
  if (!Number.isFinite(n)) return false;
  const bawah = test.batas_linearitas_bawah;
  const atas = test.batas_linearitas_atas;
  if (bawah !== null && bawah !== undefined && n < bawah) return true;
  if (atas !== null && atas !== undefined && n > atas) return true;
  return false;
}

export function teksLinearitas(test) {
  if (!test) return "";
  const bawah = test.batas_linearitas_bawah;
  const atas = test.batas_linearitas_atas;
  if (bawah === null || bawah === undefined) {
    if (atas === null || atas === undefined) return "";
    return `≤ ${atas}${test.satuan ? ` ${test.satuan}` : ""}`;
  }
  if (atas === null || atas === undefined)
    return `≥ ${bawah}${test.satuan ? ` ${test.satuan}` : ""}`;
  return `${bawah} – ${atas}${test.satuan ? ` ${test.satuan}` : ""}`;
}
/**
 * Urutan baku item hasil (input, validasi, cetak): bagian dikelompokkan menurut urutan
 * terkecil di dalamnya, lalu kolom "Urutan tampil" Master Pemeriksaan, lalu nama dengan
 * angka alami (R1 → R2 → R3). Tes tanpa urutan ditaruh setelah yang berurutan.
 */
export function urutkanItemHasil(items = [], urutanDari = (it) => it.test?.urutan) {
  const angka = (it) => {
    const v = urutanDari(it);
    const n = Number(v);
    return v === null || v === undefined || v === "" || !Number.isFinite(n) ? Infinity : n;
  };
  const bagianDari = (it) => it.bagian || "Lain-lain";
  const rank = new Map();
  items.forEach((it) => {
    const b = bagianDari(it);
    const u = angka(it);
    if (!rank.has(b) || u < rank.get(b)) rank.set(b, u);
  });
  const selisih = (x, y) => (x === y ? 0 : x < y ? -1 : 1);
  return [...items].sort((a, b) => {
    const ba = bagianDari(a);
    const bb = bagianDari(b);
    if (ba !== bb) {
      return selisih(rank.get(ba), rank.get(bb)) || ba.localeCompare(bb, "id");
    }
    return (
      selisih(angka(a), angka(b)) ||
      String(a.test_nama || "").localeCompare(String(b.test_nama || ""), "id", {
        numeric: true,
        sensitivity: "base",
      })
    );
  });
}
