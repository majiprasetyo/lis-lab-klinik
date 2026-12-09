// Pemeriksaan kolektif / MCU instansi: baca daftar peserta yang ditempel dari Excel
// (atau berkas CSV) menjadi data pasien yang siap didaftarkan.

export const BATAS_PESERTA = 500;

/** Urutan kolom bila daftar tidak memakai baris judul. */
export const KOLOM_PESERTA = [
  ["nama", "Nama"],
  ["nik", "NIK"],
  ["tgl_lahir", "Tgl lahir"],
  ["jenis_kelamin", "L/P"],
  ["no_hp", "No HP"],
  ["alamat", "Alamat"],
];

const ALIAS = {
  nama: /^(nama|nama\s*(lengkap|peserta|pegawai|karyawan|pasien))$/,
  nik: /^(nik|no\.?\s*ktp|nomor\s*(induk\s*kependudukan|ktp))$/,
  tgl_lahir: /^(tgl\.?|tanggal)\s*lahir$/,
  jenis_kelamin: /^(jk|l\/p|jenis\s*kelamin|gender|sex)$/,
  no_hp: /^(no\.?\s*(hp|telp|telepon|wa)|telepon|hp|whatsapp)$/,
  alamat: /^alamat$/,
};

export const CONTOH_PESERTA = [
  "Nama\tNIK\tTgl lahir\tL/P\tNo HP\tAlamat",
  "Budi Santoso\t3214010101900001\t01/01/1990\tL\t081234567890\tJl. Veteran 1 Purwakarta",
  "Siti Aminah\t3214014502920002\t05/02/1992\tP\t\t",
].join("\n");

function pecahBaris(baris, pemisah) {
  if (pemisah === "\t") return baris.split("\t");
  // CSV sederhana dengan dukungan tanda kutip.
  const hasil = [];
  let isi = "";
  let kutip = false;
  for (let i = 0; i < baris.length; i += 1) {
    const c = baris[i];
    if (c === '"') {
      if (kutip && baris[i + 1] === '"') {
        isi += '"';
        i += 1;
      } else kutip = !kutip;
    } else if (c === pemisah && !kutip) {
      hasil.push(isi);
      isi = "";
    } else isi += c;
  }
  hasil.push(isi);
  return hasil;
}

function tebakPemisah(baris) {
  const hitung = (c) => baris.reduce((n, b) => n + (b.split(c).length - 1), 0);
  if (hitung("\t")) return "\t";
  return hitung(";") >= hitung(",") ? ";" : ",";
}

/** "31/12/1990", "31-12-1990", "1990-12-31" → "1990-12-31" (kosong bila tidak sah). */
export function normalTanggal(teks) {
  const t = String(teks || "").trim();
  let y;
  let m;
  let d;
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) [, y, m, d] = r;
  else {
    r = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (!r) return "";
    [, d, m, y] = r;
  }
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const tgl = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(tgl.getTime()) || tgl.toISOString().slice(0, 10) !== iso) return "";
  return iso;
}

export function normalJenisKelamin(teks) {
  const t = String(teks || "")
    .trim()
    .toLowerCase();
  if (/^(l|lk|laki|laki-laki|laki laki|pria|m|male)$/.test(t)) return "L";
  if (/^(p|pr|perempuan|wanita|w|f|female)$/.test(t)) return "P";
  return "";
}

/**
 * Baca teks tempelan Excel / CSV.
 * Hasil: { peserta: [{baris, nama, nik, tgl_lahir, jenis_kelamin, no_hp, alamat, galat[]}] }.
 */
export function bacaPeserta(teks, hariIni = new Date().toISOString().slice(0, 10)) {
  const baris = String(teks || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((b) => b.replace(/\s+$/, ""))
    .filter((b) => b.trim());
  if (!baris.length) return { peserta: [] };

  const pemisah = tebakPemisah(baris);
  const sel = baris.map((b) => pecahBaris(b, pemisah).map((s) => s.trim()));

  // Baris judul dikenali dari nama kolom; tanpa judul dipakai urutan KOLOM_PESERTA.
  const judul = sel[0].map((s) => s.toLowerCase().replace(/\s+/g, " "));
  const posisi = {};
  judul.forEach((j, i) => {
    const kunci = Object.keys(ALIAS).find((k) => ALIAS[k].test(j));
    if (kunci && posisi[kunci] === undefined) posisi[kunci] = i;
  });
  const adaJudul = posisi.nama !== undefined;
  if (!adaJudul) KOLOM_PESERTA.forEach(([k], i) => (posisi[k] = i));

  const nikTerpakai = new Map();
  const peserta = sel.slice(adaJudul ? 1 : 0).map((s, i) => {
    const ambil = (k) => (posisi[k] === undefined ? "" : s[posisi[k]] || "");
    const nik = ambil("nik").replace(/\D/g, "");
    const tglMentah = ambil("tgl_lahir");
    const jkMentah = ambil("jenis_kelamin");
    const p = {
      baris: i + (adaJudul ? 2 : 1),
      nama: ambil("nama").replace(/\s+/g, " "),
      nik,
      tgl_lahir: normalTanggal(tglMentah),
      jenis_kelamin: normalJenisKelamin(jkMentah),
      no_hp: ambil("no_hp").replace(/[^\d+]/g, ""),
      alamat: ambil("alamat"),
      galat: [],
    };
    if (!p.nama) p.galat.push("Nama kosong");
    if (!p.tgl_lahir)
      p.galat.push(tglMentah ? `Tgl lahir "${tglMentah}" tidak dikenali` : "Tgl lahir kosong");
    else if (p.tgl_lahir > hariIni) p.galat.push("Tgl lahir di masa depan");
    if (!p.jenis_kelamin)
      p.galat.push(
        jkMentah ? `Jenis kelamin "${jkMentah}" tidak dikenali` : "Jenis kelamin kosong"
      );
    if (nik && nik.length !== 16) p.galat.push("NIK harus 16 digit");
    if (nik.length === 16) {
      if (nikTerpakai.has(nik)) p.galat.push(`NIK sama dengan baris ${nikTerpakai.get(nik)}`);
      else nikTerpakai.set(nik, p.baris);
    }
    return p;
  });

  return { peserta };
}

/** Ringkasan status satu peserta pada halaman detail kolektif. */
export const STATUS_SURAT_KOLEKTIF = {
  terbit: ["Terbit", "green"],
  layak: ["Siap terbit", "blue"],
  tidak_layak: ["Tidak memenuhi", "red"],
  menunggu: ["Menunggu hasil", "gray"],
};
