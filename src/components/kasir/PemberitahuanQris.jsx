import { useEffect, useRef, useSyncExternalStore } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { buatPengumum } from "@/lib/antrean";
import { terbilang } from "@/lib/kasir";
import { rupiah } from "@/lib/format";
import { useQrisMasuk } from "@/lib/useQrisMasuk";

// ——— Pengaturan suara (per peramban) ———
const KUNCI_SUARA = "lis.qris.suara";
const pendengarSuara = new Set();

function suaraAktif() {
  try {
    return localStorage.getItem(KUNCI_SUARA) !== "0";
  } catch {
    return true;
  }
}

export function setSuaraQris(aktif) {
  try {
    localStorage.setItem(KUNCI_SUARA, aktif ? "1" : "0");
  } catch {
    /* abaikan */
  }
  for (const fn of pendengarSuara) fn();
}

export function useSuaraQris() {
  return useSyncExternalStore(
    (fn) => {
      pendengarSuara.add(fn);
      return () => pendengarSuara.delete(fn);
    },
    suaraAktif,
    () => true
  );
}

// ——— Pengaturan cetak kwitansi otomatis saat QRIS masuk (per peramban) ———
const KUNCI_CETAK_OTOMATIS = "lis.qris.cetak_otomatis";
const pendengarCetakOtomatis = new Set();

export function cetakOtomatisQrisAktif() {
  try {
    return localStorage.getItem(KUNCI_CETAK_OTOMATIS) !== "0";
  } catch {
    return true;
  }
}

export function setCetakOtomatisQris(aktif) {
  try {
    localStorage.setItem(KUNCI_CETAK_OTOMATIS, aktif ? "1" : "0");
  } catch {
    /* abaikan */
  }
  for (const fn of pendengarCetakOtomatis) fn();
}

export function useCetakOtomatisQris() {
  return useSyncExternalStore(
    (fn) => {
      pendengarCetakOtomatis.add(fn);
      return () => pendengarCetakOtomatis.delete(fn);
    },
    cetakOtomatisQrisAktif,
    () => true
  );
}


// Pemutar suara dibuat sekali, setelah ada klik/sentuhan pertama (aturan autoplay browser).
let pengumum = null;
function pemutar() {
  if (!pengumum && typeof window !== "undefined") pengumum = buatPengumum();
  return pengumum;
}

export const KALIMAT_QRIS_BAWAAN = "Pembayaran QRIS diterima, {nominal}.";

/** Kalimat yang diucapkan; `{nominal}` diganti nominal terbilang. Tanpa penanda → nominal di akhir. */
export function kalimatQris(nominal, template) {
  const pola = String(template || "").trim() || KALIMAT_QRIS_BAWAAN;
  const angka = terbilang(nominal);
  return pola.includes("{nominal}") ? pola.split("{nominal}").join(angka) : `${pola} ${angka}.`;
}

export function tesSuaraQris(template, nominal = 55000) {
  return pemutar()?.umumkanTeks(kalimatQris(nominal, template));
}

function KartuQris({ q }) {
  const jam = q.waktu_transaksi
    ? new Date(q.waktu_transaksi).toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return (
    <div className="flex w-[340px] items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 shadow-lg">
      <CheckCircle2 className="h-9 w-9 shrink-0 text-emerald-600" />
      <div className="min-w-0">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-emerald-800">
          QRIS masuk{jam ? ` · ${jam}` : ""}
        </p>
        <p className="tnum text-[24px] font-bold leading-tight text-emerald-900">
          Rp {rupiah(q.nominal)}
        </p>
        <p className="tnum text-[11px] text-emerald-800">RRN {q.rrn}</p>
      </div>
    </div>
  );
}

/**
 * Pemberitahuan "soundbox": setiap notifikasi QRIS baru dari email bank → kartu hijau + suara.
 * Dipasang di AppShell untuk kasir, jadi berbunyi di halaman mana pun selama tab terbuka.
 */
export function PemberitahuanQris({ aktif }) {
  const { items, siap, kalimat } = useQrisMasuk(aktif);
  const terlihat = useRef(null);
  const suara = useSuaraQris();

  // Siapkan pemutar pada interaksi pertama agar suara boleh diputar.
  useEffect(() => {
    if (!aktif) return undefined;
    const siapkan = () => pemutar();
    window.addEventListener("pointerdown", siapkan, { once: true });
    window.addEventListener("keydown", siapkan, { once: true });
    return () => {
      window.removeEventListener("pointerdown", siapkan);
      window.removeEventListener("keydown", siapkan);
    };
  }, [aktif]);

  useEffect(() => {
    if (!aktif || !siap) return;
    // Pemuatan pertama: catat yang sudah ada tanpa diumumkan.
    if (!terlihat.current) {
      terlihat.current = new Set(items.map((q) => q.id));
      return;
    }
    const baru = items.filter((q) => !terlihat.current.has(q.id)).reverse();
    for (const q of baru) {
      terlihat.current.add(q.id);
      if (q.dipakai) continue;
      toast.custom(() => <KartuQris q={q} />, { duration: 20000 });
      if (suara) pemutar()?.umumkanTeks(kalimatQris(q.nominal, kalimat));
    }
  }, [aktif, siap, items, suara, kalimat]);

  return null;
}
