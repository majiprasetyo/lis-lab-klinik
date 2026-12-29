// Penomoran otomatis: rekam medis (RM-000001) dan nomor laboratorium (LK-YYMMDD-0001).
import { AsyncLocalStorage } from "node:async_hooks";
import { secrets } from "base44:runtime";
import { transaksi } from "lis-platform/core";
import { tanggalJakarta } from "@/lib/waktu";

const MCU_HAJI_API_BAWAAN = "https://mcuhaji.base44.app/api/entities";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

const antreanKunci = new Map();
// Kunci yang sudah dipegang alur ini lewat denganTransaksi().
const kunciDipegang = new AsyncLocalStorage();

/**
 * Jalankan operasi penomoran unik satu per satu per kunci agar dua permintaan
 * bersamaan tidak membaca nomor terakhir yang sama.
 */
export async function denganKunci(kunci, fn) {
  const dipegang = kunciDipegang.getStore();
  if (dipegang?.has(kunci)) return fn();
  // Kunci baru di tengah transaksi akan lepas sebelum data tersimpan (nomor bisa dobel).
  if (dipegang) throw new Error(`Kunci ${kunci} harus disebut di denganTransaksi().`);
  const sebelumnya = antreanKunci.get(kunci) || Promise.resolve();
  let lepas;
  const giliran = new Promise((resolve) => {
    lepas = resolve;
  });
  const ekor = sebelumnya.then(() => giliran);
  antreanKunci.set(kunci, ekor);
  await sebelumnya;
  try {
    return await fn();
  } finally {
    lepas();
    if (antreanKunci.get(kunci) === ekor) antreanKunci.delete(kunci);
  }
}

/**
 * Jalankan beberapa langkah tulis sebagai satu kesatuan: tersimpan semua atau batal semua.
 * Kunci diambil sebelum transaksi dibuka dan baru dilepas setelah tersimpan, sehingga permintaan
 * berikutnya selalu melihat data yang sudah jadi. Urutan kunci diseragamkan agar tidak saling tunggu.
 */
export function denganTransaksi(kunci, fn) {
  const urut = [...new Set(kunci)].sort();
  const jalan = (i) =>
    i < urut.length
      ? denganKunci(urut[i], () => jalan(i + 1))
      : kunciDipegang.run(new Set(urut), () => transaksi(fn));
  return jalan(0);
}

/** Hitung nomor urut berikutnya dari nomor terakhir dengan awalan tertentu. */
export function nomorBerikutnya(terakhir, prefix, digit = 4) {
  const teks = String(terakhir || "");
  const urut = teks.startsWith(prefix) ? Number(teks.slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(urut + 1).padStart(digit, "0")}`;
}

export async function nomorRm(svc) {
  const res = await svc.entities.Patient.list({ sort: "-no_rm", limit: 1 });
  const terakhir = daftar(res)[0]?.no_rm || "";
  const angka = Number(String(terakhir).replace(/\D/g, "")) || 0;
  return `RM-${String(angka + 1).padStart(6, "0")}`;
}

export async function nomorLab(svc, ref = new Date()) {
  const tgl = tanggalJakarta(ref).replace(/-/g, "");
  const prefix = `LK-${tgl.slice(2)}-`;
  // Cari nomor terakhir dengan awalan tanggal yang sama (bukan nomor terbesar global),
  // agar order bertanggal lain tidak membuat penghitung hari ini mulai ulang.
  const res = await svc.entities.Order.filter(
    { no_lab: { $regex: `^${prefix}` } },
    { sort: "-no_lab", limit: 1 }
  );
  const terakhir = daftar(res)[0]?.no_lab || "";
  const urut = terakhir.startsWith(prefix) ? Number(terakhir.slice(prefix.length)) || 0 : 0;
  // Nomor harian bersama: nomor MCU Haji pada tanggal yang sama ikut dihitung.
  const urutMcu = await urutMcuHaji(tgl);
  return `${prefix}${String(Math.max(urut, urutMcu) + 1).padStart(4, "0")}`;
}

/**
 * Urutan terakhir pendaftaran MCU Haji hari itu (MCU-1448-DDMM-NNN), 0 bila tidak tersedia.
 * Aktif hanya bila MCU_HAJI_TOKEN diisi. Gagal/lambat (> 3 dtk) tidak menghambat pendaftaran.
 */
async function urutMcuHaji(tgl) {
  const token = String(secrets.get("MCU_HAJI_TOKEN") || "").trim();
  if (!token) return 0;
  const base = String(secrets.get("MCU_HAJI_API_URL") || MCU_HAJI_API_BAWAAN).replace(/\/$/, "");
  const ddmm = `${tgl.slice(6, 8)}${tgl.slice(4, 6)}`;
  const q = encodeURIComponent(
    JSON.stringify({ nomor_registrasi: { $regex: `^MCU-1448-${ddmm}-` } })
  );
  try {
    const res = await fetch(`${base}/PendaftaranMCU?q=${q}&limit=1&sort=-nomor_registrasi`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      console.warn(`[nomor] MCU Haji HTTP ${res.status}; nomor lab memakai urutan LIS saja`);
      return 0;
    }
    const nomor = daftar(await res.json())[0]?.nomor_registrasi || "";
    return Number((/(\d+)$/.exec(nomor) || [])[1]) || 0;
  } catch (err) {
    console.warn(`[nomor] MCU Haji tidak terjangkau (${err?.name || err}); urutan LIS saja`);
    return 0;
  }
}
