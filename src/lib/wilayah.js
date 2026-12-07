// Data wilayah Indonesia berkode Kemendagri (mis. 32.14.01.1001) — sama dengan
// kode 6 digit awal NIK. Dimuat lewat /api/wilayah dengan cache memori + localStorage.
import { rapikanAlamat } from "@/lib/jalan";

const BASE = "/api/wilayah";
const AWALAN_SIMPAN = "wilayah:k2:";
const memori = new Map();

/** Default wilayah kerja: Jawa Barat — Kabupaten Purwakarta. */
export const WILAYAH_DEFAULT = {
  provinsi_kode: "32",
  provinsi: "Jawa Barat",
  kabupaten_kode: "32.14",
  kabupaten: "Kabupaten Purwakarta",
};

/** Pola kode Kemendagri per jenjang. */
export const POLA_KODE = {
  provinsi: /^\d{2}$/,
  kabupaten: /^\d{2}\.\d{2}$/,
  kecamatan: /^\d{2}\.\d{2}\.\d{2}$/,
  desa: /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/,
};

export const kodeSah = (tingkat, kode) => POLA_KODE[tingkat].test(String(kode || ""));

const AKRONIM = ["DKI", "DIY"];

/** "KABUPATEN PURWAKARTA" → "Kabupaten Purwakarta". */
export function rapikanWilayah(v) {
  const teks = String(v || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!teks) return "";
  return teks
    .toLowerCase()
    .split(" ")
    .map((k) =>
      AKRONIM.includes(k.toUpperCase()) ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1)
    )
    .join(" ");
}

/** Bandingkan nama wilayah tanpa beda huruf besar/kecil & spasi. */
export function samaNama(a, b) {
  return rapikanWilayah(a).toLowerCase() === rapikanWilayah(b).toLowerCase();
}

function bacaSimpan(kunci) {
  if (typeof window === "undefined") return null;
  try {
    const teks = window.localStorage.getItem(AWALAN_SIMPAN + kunci);
    return teks ? JSON.parse(teks) : null;
  } catch {
    return null;
  }
}

function tulisSimpan(kunci, data) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AWALAN_SIMPAN + kunci, JSON.stringify(data));
  } catch {
    /* penyimpanan penuh — cukup pakai cache memori */
  }
}

async function ambil(tingkat, kode) {
  const kunci = `${tingkat}:${kode || "-"}`;
  if (memori.has(kunci)) return memori.get(kunci);
  const tersimpan = bacaSimpan(kunci);
  if (tersimpan?.length) {
    memori.set(kunci, tersimpan);
    return tersimpan;
  }
  const q = new URLSearchParams({ tingkat });
  if (kode) q.set("kode", kode);
  const res = await fetch(`${BASE}?${q}`);
  if (!res.ok) throw new Error(`Gagal memuat data wilayah (${res.status})`);
  const data = ((await res.json()).data || []).map((w) => ({
    kode: w.kode,
    nama: rapikanWilayah(w.nama),
  }));
  memori.set(kunci, data);
  tulisSimpan(kunci, data);
  return data;
}

export const ambilProvinsi = () => ambil("provinsi", "");
export const ambilKabupaten = (kodeProvinsi) => ambil("kabupaten", kodeProvinsi);
export const ambilKecamatan = (kodeKabupaten) => ambil("kecamatan", kodeKabupaten);
export const ambilDesa = (kodeKecamatan) => ambil("desa", kodeKecamatan);

/** 6 digit awal NIK → kode provinsi/kabupaten/kecamatan Kemendagri. */
export function wilayahDariNik(nik) {
  const d = String(nik || "").replace(/\D/g, "");
  if (d.length !== 16) return null;
  const provinsi = d.slice(0, 2);
  const kabupaten = `${provinsi}.${d.slice(2, 4)}`;
  return { provinsi, kabupaten, kecamatan: `${kabupaten}.${d.slice(4, 6)}` };
}

function singkatKabupaten(nama) {
  const n = String(nama || "").trim();
  if (!n) return "";
  if (/^kabupaten\s/i.test(n)) return `Kab. ${n.replace(/^kabupaten\s+/i, "")}`;
  if (/^kota\s/i.test(n)) return `Kota ${n.replace(/^kota\s+/i, "")}`;
  return n;
}

/** Gabungan alamat lengkap untuk kolom teks `alamat` (tampilan & cetak lama). */
export function gabungAlamat(a = {}) {
  const jalan = String(a.alamat_jalan || "").trim();
  const rt = String(a.rt || "").trim();
  const rw = String(a.rw || "").trim();
  const tiga = (v) => (v ? v.padStart(3, "0") : "-");
  const rtRw = rt || rw ? `RT ${tiga(rt)}/RW ${tiga(rw)}` : "";
  return rapikanAlamat(
    [
      jalan,
      rtRw,
      a.desa ? `Ds. ${a.desa}` : "",
      a.kecamatan ? `Kec. ${a.kecamatan}` : "",
      singkatKabupaten(a.kabupaten),
      String(a.provinsi || "").trim(),
    ]
      .filter(Boolean)
      .join(", ")
  );
}