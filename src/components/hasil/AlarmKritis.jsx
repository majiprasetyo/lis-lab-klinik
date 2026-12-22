import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { BellRing, Hand, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { buatPengumum } from "@/lib/antrean";
import { alarmKritisFn, tanganiKritisFn } from "@/lib/server-fns";

// Alarm hasil kritis: komputer lab berbunyi (bip darurat + ucapan) berulang tiap menit
// sampai hasil kritis dilaporkan, atau ada petugas menekan "Saya tangani" (diam 10 menit).
const JEDA_CEK_MS = 10000;
const ULANG_MS = 60000;
const DIAM_MS = 10 * 60000;

// ——— penarik data bersama ———
let data = { items: [] };
let timer = null;
let pemakai = 0;
const pendengar = new Set();
const kabari = () => pendengar.forEach((fn) => fn());

let sedangMemuat = false;

export async function segarkanAlarm() {
  if (sedangMemuat) return;
  sedangMemuat = true;
  try {
    data = await alarmKritisFn();
    kabari();
  } catch {
    /* coba lagi pada putaran berikutnya */
  } finally {
    sedangMemuat = false;
  }
}

function useDataAlarm(aktif) {
  const snap = useSyncExternalStore(
    (fn) => {
      pendengar.add(fn);
      return () => pendengar.delete(fn);
    },
    () => data,
    () => data
  );
  useEffect(() => {
    if (!aktif) return undefined;
    pemakai += 1;
    if (!timer) {
      segarkanAlarm();
      timer = setInterval(segarkanAlarm, JEDA_CEK_MS);
    }
    return () => {
      pemakai -= 1;
      if (pemakai <= 0) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, [aktif]);
  return snap;
}

// ——— suara ———
let pengumum = null;
const pemutar = () => (pengumum ??= typeof window !== "undefined" ? buatPengumum() : null);

/** "6.8" → "6,8" agar dibaca "enam koma delapan". */
const angkaUcap = (v) => String(v || "").replace(/(\d)\.(\d)/g, "$1,$2");
const ekorLab = (no) =>
  String(no || "")
    .replace(/\D/g, "")
    .slice(-4)
    .split("")
    .join(" ");

export function kalimatKritis(items) {
  const h = items[0];
  const lain = items.length > 1 ? ` Dan ${items.length - 1} hasil kritis lain.` : "";
  return `Perhatian. Hasil kritis. ${h.test_nama}, ${angkaUcap(h.nilai)}. Nomor lab akhiran ${ekorLab(h.no_lab)}. Segera ditangani.${lain}`;
}

export function tesAlarmKritis() {
  return pemutar()?.alarm(
    "Perhatian. Hasil kritis. Kalium, 6,8. Nomor lab akhiran 0 0 0 1. Segera ditangani. Ini hanya tes."
  );
}

const TAHAP = {
  diperiksa: { label: "perlu verifikasi", ke: (id) => `/input-hasil/${id}` },
  diverifikasi: { label: "perlu validasi", ke: () => "/validasi" },
  divalidasi: { label: "perlu dilaporkan", ke: () => "/validasi" },
};

const sedangDiam = (h, now) =>
  h.ditangani_waktu && now - new Date(h.ditangani_waktu).getTime() < DIAM_MS;

/** Spanduk merah + bunyi berulang. Dipasang di AppShell untuk analis, validator, admin. */
export function AlarmKritis({ aktif }) {
  const { items } = useDataAlarm(aktif);
  const [now, setNow] = useState(() => Date.now());
  const [sibuk, setSibuk] = useState("");
  const terakhirBunyi = useRef(0);
  const dikenal = useRef(new Set());

  useEffect(() => {
    if (!aktif) return undefined;
    const siapkan = () => pemutar();
    window.addEventListener("pointerdown", siapkan, { once: true });
    window.addEventListener("keydown", siapkan, { once: true });
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      window.removeEventListener("pointerdown", siapkan);
      window.removeEventListener("keydown", siapkan);
      clearInterval(id);
    };
  }, [aktif]);

  const berbunyi = (items || []).filter((h) => !sedangDiam(h, now));

  // Bunyi segera bila ada hasil kritis baru, lalu ulang tiap menit selama belum ditangani.
  useEffect(() => {
    if (!aktif || !berbunyi.length) return;
    const baru = berbunyi.some((h) => !dikenal.current.has(h.id));
    berbunyi.forEach((h) => dikenal.current.add(h.id));
    if (baru || Date.now() - terakhirBunyi.current >= ULANG_MS) {
      terakhirBunyi.current = Date.now();
      pemutar()?.alarm(kalimatKritis(berbunyi));
    }
  }, [aktif, berbunyi, now]);

  // Judul tab berkedip agar terlihat dari taskbar.
  useEffect(() => {
    if (!aktif || !berbunyi.length) return undefined;
    const asli = document.title.replace(/^⚠ KRITIS · /, "");
    let nyala = false;
    const id = setInterval(() => {
      nyala = !nyala;
      document.title = nyala ? `⚠ KRITIS · ${asli}` : asli;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = asli;
    };
  }, [aktif, berbunyi.length]);

  async function tangani(h) {
    setSibuk(h.id);
    try {
      await tanganiKritisFn({ data: { result_id: h.id } });
      toast.success(`Ditangani: ${h.test_nama} ${h.no_lab}. Alarm diam 10 menit.`);
      await segarkanAlarm();
    } catch (err) {
      toast.error(err?.message || "Gagal mencatat");
    } finally {
      setSibuk("");
    }
  }

  if (!aktif || !items?.length) return null;
  return (
    <div
      role="alert"
      className="sticky top-14 z-20 border-b border-red-300 bg-red-600 px-3 py-2 text-white shadow md:px-6"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-1.5">
        {items.slice(0, 4).map((h) => {
          const tahap = TAHAP[h.status] || TAHAP.diperiksa;
          const diam = sedangDiam(h, now);
          return (
            <div key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <BellRing className={diam ? "h-4 w-4 opacity-60" : "h-4 w-4 animate-bounce"} />
              <span className="font-bold uppercase tracking-wide">Hasil kritis</span>
              <span className="font-semibold">
                {h.test_nama}: {h.nilai} {h.satuan}
              </span>
              <span className="tnum">{h.no_lab}</span>
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold">
                {tahap.label}
              </span>
              {diam ? (
                <span className="text-[11px] text-red-100">
                  ditangani {h.ditangani_nama}{" "}
                  {new Date(h.ditangani_waktu).toLocaleTimeString("id-ID", {
                    timeZone: "Asia/Jakarta",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              ) : null}
              <span className="ml-auto flex gap-1.5">
                <Link
                  to={tahap.ke(h.order_id)}
                  className="rounded-lg bg-white px-2.5 py-1 text-[12px] font-bold text-red-700 hover:bg-red-50"
                >
                  Buka
                </Link>
                {!diam ? (
                  <button
                    type="button"
                    onClick={() => tangani(h)}
                    disabled={sibuk === h.id}
                    className="flex items-center gap-1 rounded-lg border border-white/70 px-2.5 py-1 text-[12px] font-bold hover:bg-white/10"
                  >
                    {sibuk === h.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Hand className="h-3.5 w-3.5" />
                    )}
                    Saya tangani
                  </button>
                ) : null}
              </span>
            </div>
          );
        })}
        {items.length > 4 ? (
          <p className="text-[12px] text-red-100">+{items.length - 4} hasil kritis lain</p>
        ) : null}
      </div>
    </div>
  );
}
