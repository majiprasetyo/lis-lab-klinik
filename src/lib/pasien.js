// Validasi & normalisasi data pasien.

/** Nama pasien: HURUF KAPITAL semua, spasi ganda dirapikan jadi satu. */
export function rapikanNama(v) {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .replace(/^\s+/, "")
    .toUpperCase();
}

export function normalisasiNik(v) {
  return String(v || "").replace(/\D/g, "").slice(0, 16);
}

export function nikValid(nik) {
  return /^\d{16}$/.test(String(nik || "").trim());
}

export const STATUS_KAWIN = ["belum_kawin", "kawin", "cerai_hidup", "cerai_mati"];

export const LABEL_STATUS_KAWIN = {
  belum_kawin: "Belum kawin",
  kawin: "Kawin",
  cerai_hidup: "Cerai hidup",
  cerai_mati: "Cerai mati",
};

/** Usia dalam tahun penuh; null bila tanggal lahir tidak valid. */
export function usiaTahun(tgl_lahir, ref = new Date()) {
  const [y, m, d] = String(tgl_lahir || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  let u = ref.getFullYear() - y;
  if (ref.getMonth() + 1 < m || (ref.getMonth() + 1 === m && ref.getDate() < d)) u -= 1;
  return u;
}

export const UMUR_MAKS = 120;

/** YYYY-MM-DD → Date, atau null bila tanggal tidak ada di kalender (mis. 31/02). */
export function tanggalValid(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

/** Pesan kesalahan tanggal lahir; kosong berarti valid. */
export function pesanTanggalLahir(iso) {
  if (!String(iso || "")) return "";
  const dt = tanggalValid(iso);
  if (!dt) return "Tanggal lahir tidak ada di kalender";
  const hariIni = new Date();
  hariIni.setHours(0, 0, 0, 0);
  if (dt > hariIni) return "Tanggal lahir tidak boleh di masa depan";
  if (usiaTahun(iso) > UMUR_MAKS) return `Umur tidak boleh lebih dari ${UMUR_MAKS} tahun`;
  return "";
}

/** Usia siap tampil: "35 th 3 bln", atau "5 bln 12 hr" untuk bayi. */
export function usiaLengkap(iso, ref = new Date()) {
  const dt = tanggalValid(iso);
  if (!dt) return "";
  const kini = new Date(ref);
  kini.setHours(0, 0, 0, 0);
  if (dt > kini) return "";
  let th = kini.getFullYear() - dt.getFullYear();
  let bl = kini.getMonth() - dt.getMonth();
  let hr = kini.getDate() - dt.getDate();
  if (hr < 0) {
    bl -= 1;
    hr += new Date(kini.getFullYear(), kini.getMonth(), 0).getDate();
  }
  if (bl < 0) {
    th -= 1;
    bl += 12;
  }
  if (th > 0) return `${th} th ${bl} bln`;
  if (bl > 0) return `${bl} bln ${hr} hr`;
  return `${hr} hr`;
}

/** Tanggal lahir dari NIK (digit 7-12); perempuan bila tanggal > 40. */
export function tglLahirDariNik(nik) {
  const d = String(nik || "").replace(/\D/g, "");
  if (d.length !== 16) return "";
  let hari = Number(d.slice(6, 8));
  if (hari > 40) hari -= 40;
  const bulan = Number(d.slice(8, 10));
  const yy = Number(d.slice(10, 12));
  const kini = new Date().getFullYear() % 100;
  const tahun = yy > kini ? 1900 + yy : 2000 + yy;
  const iso = `${tahun}-${String(bulan).padStart(2, "0")}-${String(hari).padStart(2, "0")}`;
  return tanggalValid(iso) ? iso : "";
}

/** Jenis kelamin dari NIK: tanggal > 40 berarti perempuan. */
export function jkDariNik(nik) {
  const d = String(nik || "").replace(/\D/g, "");
  if (d.length !== 16) return "";
  return Number(d.slice(6, 8)) > 40 ? "P" : "L";
}

/** Pasien 18 tahun ke atas wajib mengisi status perkawinan. */
export function perluStatusKawin(tgl_lahir) {
  const u = usiaTahun(tgl_lahir);
  return u !== null && u >= 18;
}

/** Sapaan otomatis: An. (<18 th), Tn. (L dewasa), Ny. (P menikah/cerai), Nn. (P belum kawin). */
export function sapaanPasien({ tgl_lahir, jenis_kelamin, status_perkawinan } = {}) {
  const usia = usiaTahun(tgl_lahir);
  if (usia === null) return "";
  if (usia < 18) return "An.";
  if (jenis_kelamin === "L") return "Tn.";
  if (!STATUS_KAWIN.includes(status_perkawinan)) return "";
  return status_perkawinan === "belum_kawin" ? "Nn." : "Ny.";
}

/** Nama dengan sapaan, contoh "Ny. Siti Aminah". */
export function namaBersapaan(data = {}) {
  const nama = String(data.nama ?? data.nama_pasien ?? "").trim();
  const sapaan = sapaanPasien(data);
  return sapaan && nama ? `${sapaan} ${nama}` : nama;
}

/** Daftar pesan kesalahan; kosong berarti lolos validasi. */
export function validasiPasien(form) {
  const pesan = [];
  if (!String(form?.nama || "").trim()) pesan.push("Nama pasien wajib diisi");
  if (!nikValid(form?.nik)) pesan.push("NIK harus 16 digit angka");
  if (!form?.tgl_lahir) pesan.push("Tanggal lahir wajib diisi");
  else {
    const salahTanggal = pesanTanggalLahir(form.tgl_lahir);
    if (salahTanggal) pesan.push(salahTanggal);
  }
  if (!["L", "P"].includes(form?.jenis_kelamin)) pesan.push("Jenis kelamin wajib dipilih");
  if (perluStatusKawin(form?.tgl_lahir) && !STATUS_KAWIN.includes(form?.status_perkawinan)) {
    pesan.push("Status perkawinan wajib diisi untuk pasien 18 tahun ke atas");
  }
  if (String(form?.no_hp || "") && !hpValid(form?.no_hp)) {
    pesan.push("No. HP harus diawali 08 dan 10–13 digit");
  }
  return pesan;
}

/** Rapikan No. HP ke format 08xxxxxxxxxx (angka saja). */
export function normalisasiHp(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) d = `0${d.slice(2)}`;
  else if (d.startsWith("8")) d = `0${d}`;
  return d;
}

export function digitHp(v) {
  return String(v || "").replace(/\D/g, "").length;
}

/** Boleh kosong; bila diisi harus diawali 08 dan 10–13 digit. */
export function hpValid(v) {
  const d = String(v || "");
  if (!d) return true;
  return /^08\d{8,11}$/.test(d);
}

/** Tampilan mudah dibaca: 0812-3456-7890 */
export function formatHp(v) {
  return String(v || "").replace(/(\d{4})(?=\d)/g, "$1-");
}

const RENTANG_PREFIKS = [
  [811, 819],
  [821, 823],
  [828, 828],
  [831, 838],
  [851, 853],
  [855, 859],
  [877, 878],
  [881, 889],
  [895, 899],
];

/**
 * Cocokkan 6 digit tengah NIK (DDMMYY) dengan tanggal lahir & jenis kelamin.
 * Perempuan: tanggal lahir pada NIK ditambah 40.
 */
export function nikCocokLahir(nik, tgl_lahir, jenis_kelamin) {
  const d = String(nik || "").replace(/\D/g, "");
  if (d.length !== 16 || !tgl_lahir) return true;
  const [y, m, hari] = String(tgl_lahir).split("-").map(Number);
  if (!y || !m || !hari) return true;
  const tglNik = Number(d.slice(6, 8));
  const tglLahirNik = jenis_kelamin === "P" ? tglNik - 40 : tglNik;
  return (
    tglLahirNik === hari && Number(d.slice(8, 10)) === m && Number(d.slice(10, 12)) === y % 100
  );
}

/** Prefiks operator seluler Indonesia yang umum dipakai. */
export function prefiksUmum(v) {
  const m = /^08(\d{2})/.exec(String(v || ""));
  if (!m) return true;
  const n = 800 + Number(m[1]);
  return RENTANG_PREFIKS.some(([a, b]) => n >= a && n <= b);
}

export function labelJk(v) {
  return v === "L" ? "Laki-laki" : v === "P" ? "Perempuan" : "—";
}