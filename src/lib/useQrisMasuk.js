import { useEffect, useSyncExternalStore } from "react";
import { daftarQrisMasukFn } from "@/lib/server-fns";

// Satu penarik data bersama untuk notifikasi QRIS hari ini: dipakai pemberitahuan suara
// (AppShell), panel di halaman Kasir, dan form bayar — tanpa tiga kali memanggil server.
const JEDA_MS = 5000;

let data = { tanggal: "", items: [], pembaca: { aktif: false } };
let siap = false;
let pemakai = 0;
let timer = null;
const pendengar = new Set();

function kabari() {
  for (const fn of pendengar) fn();
}

let sedangMemuat = false;

export async function segarkanQris() {
  if (sedangMemuat) return;
  sedangMemuat = true;
  try {
    data = await daftarQrisMasukFn({ data: {} });
    siap = true;
    kabari();
  } catch {
    /* jaringan putus sesaat: coba lagi pada putaran berikutnya */
  } finally {
    sedangMemuat = false;
  }
}

function mulai() {
  if (timer) return;
  segarkanQris();
  timer = setInterval(segarkanQris, JEDA_MS);
}

function berhenti() {
  clearInterval(timer);
  timer = null;
}

function subscribe(fn) {
  pendengar.add(fn);
  return () => pendengar.delete(fn);
}

const ambil = () => data;
const ambilSiap = () => siap;

/** Data QRIS masuk hari ini. `aktif` false → tidak menarik data (mis. bukan peran kasir). */
export function useQrisMasuk(aktif = true) {
  const snap = useSyncExternalStore(subscribe, ambil, ambil);
  const sudah = useSyncExternalStore(subscribe, ambilSiap, ambilSiap);
  useEffect(() => {
    if (!aktif) return undefined;
    pemakai += 1;
    mulai();
    return () => {
      pemakai -= 1;
      if (pemakai <= 0) berhenti();
    };
  }, [aktif]);
  return { ...snap, siap: sudah };
}
