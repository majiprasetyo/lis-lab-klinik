/** Singkatan baku untuk alamat. */
const SINGKATAN = {
  jl: "Jl.",
  jln: "Jl.",
  jalan: "Jl.",
  kp: "Kp.",
  kmp: "Kp.",
  kampung: "Kp.",
  gg: "Gg.",
  gang: "Gg.",
  perum: "Perum.",
  perumahan: "Perum.",
  blok: "Blok",
  dsn: "Dsn.",
  dusun: "Dsn.",
  no: "No.",
  nomor: "No.",
  ds: "Ds.",
  desa: "Ds.",
  kel: "Kel.",
  kelurahan: "Kel.",
  kec: "Kec.",
  kecamatan: "Kec.",
  kab: "Kab.",
  kabupaten: "Kab.",
  rt: "RT",
  rw: "RW",
};

/** Singkatan resmi yang hurufnya tidak diubah. */
const AKRONIM = new Set(["DKI", "DIY", "NKRI", "RI"]);

/** Kata penghubung pendek: huruf kecil kecuali di awal teks. */
const PENGHUBUNG = new Set(["di", "dan", "ke"]);

function rapikanKata(kata, awal) {
  if (!kata) return kata;
  if (kata.includes("/")) {
    return kata
      .split("/")
      .map((bagian) => rapikanKata(bagian, false))
      .join("/");
  }
  const pre = /^[^\p{L}\p{N}]*/u.exec(kata)[0];
  const post = /[^\p{L}\p{N}]*$/u.exec(kata)[0];
  const inti = kata.slice(pre.length, kata.length - post.length);
  if (!inti) return kata;
  const kunci = inti.toLowerCase().replace(/\./g, "");
  if (SINGKATAN[kunci]) {
    const ganti = SINGKATAN[kunci];
    const ekor = ganti.endsWith(".") ? post.replace(/^\.+/, "") : post;
    return `${pre}${ganti}${ekor}`;
  }
  if (AKRONIM.has(inti.toUpperCase()) && inti.length <= 5) {
    return `${pre}${inti.toUpperCase()}${post}`;
  }
  if (/^[IVX]{1,3}$/.test(inti.toUpperCase())) return `${pre}${inti.toUpperCase()}${post}`;
  if (PENGHUBUNG.has(kunci) && !awal) return `${pre}${kunci}${post}`;
  if (!/\p{L}/u.test(inti)) return kata; // angka & simbol tidak diubah
  const rapi = inti.charAt(0).toUpperCase() + inti.slice(1).toLowerCase();
  return `${pre}${rapi}${post}`;
}

/** Rapikan alamat: spasi ganda, Title Case, singkatan baku (Kp., Jl., Ds., RT, RW…). Angka tidak diubah. */
export function rapikanAlamat(teks) {
  const bersih = String(teks || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!bersih) return "";
  return bersih
    .split(" ")
    .map((kata, i) => rapikanKata(kata, i === 0))
    .join(" ");
}

/** Nama lama — dipakai kolom jalan/kampung. */
export function rapikanJalan(teks) {
  return rapikanAlamat(teks);
}

/** Kunci pembanding: huruf kecil, tanpa tanda baca, singkatan diseragamkan. */
export function kunciJalan(teks) {
  return rapikanAlamat(teks)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Jarak edit (Levenshtein) antara dua teks pendek. */
export function jarakEdit(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let sebelum = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i += 1) {
    const baris = [i];
    for (let j = 1; j <= t.length; j += 1) {
      const biaya = s[i - 1] === t[j - 1] ? 0 : 1;
      baris[j] = Math.min(baris[j - 1] + 1, sebelum[j] + 1, sebelum[j - 1] + biaya);
    }
    sebelum = baris;
  }
  return sebelum[t.length];
}

/** True bila dua kunci hanya berbeda pada angkanya (rumah berbeda, bukan salah tulis). */
export function bedaAngkaSaja(a, b) {
  const buang = (v) => String(v || "").replace(/\d+/g, "#");
  return buang(a) === buang(b);
}