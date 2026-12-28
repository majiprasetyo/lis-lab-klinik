import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LayarMemuat } from "@/components/common/LayarMemuat";
import { Volume2, VolumeX } from "lucide-react";
import { layarAntreanFn } from "@/lib/server-fns";
import { buatPengumum, kunciPerangkat } from "@/lib/antrean";
import { TZ } from "@/lib/waktu";

// Layar TV ruang tunggu: nomor yang sedang dipanggil + suara panggilan. Tanpa login: perangkat dibuka
// sekali dengan alamat /layar-antrean?kunci=<ANTREAN_KUNCI_PERANGKAT>.
export const Route = createFileRoute("/layar-antrean")({
  ssr: false,
  pendingComponent: LayarMemuat,
  component: LayarAntrean,
  head: () => ({ meta: [{ title: "Layar Antrean · Labkes Purwakarta" }] }),
});

const INTERVAL_MS = 2000;

function LayarAntrean() {
  const [kunci] = useState(() => kunciPerangkat());
  const [data, setData] = useState(null);
  const [pesan, setPesan] = useState("");
  const [suaraAktif, setSuaraAktif] = useState(false);
  const [sorot, setSorot] = useState(false);
  const pengumumRef = useRef(null);
  const terlihatRef = useRef(null); // Map id → jumlah_panggil yang sudah diumumkan
  const jam = useJam();

  useEffect(() => {
    if (!kunci) return undefined;
    let berhenti = false;
    let timer;

    async function muat() {
      try {
        const d = await layarAntreanFn({ data: { kunci } });
        if (berhenti) return;
        setData(d);
        setPesan("");
        umumkanYangBaru(d);
      } catch (e) {
        if (!berhenti) setPesan(e?.message || "Tidak dapat terhubung ke server.");
      } finally {
        if (!berhenti) timer = setTimeout(muat, INTERVAL_MS);
      }
    }

    function umumkanYangBaru(d) {
      const semua = [d.terkini, ...(d.riwayat || [])].filter(Boolean);
      const lama = terlihatRef.current;
      const baru = new Map(semua.map((a) => [a.id, a.jumlah_panggil]));
      terlihatRef.current = baru;
      if (!lama) return; // muatan pertama: jangan umumkan panggilan lama
      const perlu = semua
        .filter((a) => (lama.get(a.id) || 0) < a.jumlah_panggil)
        .sort((a, b) => String(a.waktu_panggil).localeCompare(String(b.waktu_panggil)));
      if (!perlu.length) return;
      setSorot(true);
      setTimeout(() => setSorot(false), 6000);
      for (const a of perlu) pengumumRef.current?.umumkan(a.nomor, a.loket);
    }

    muat();
    return () => {
      berhenti = true;
      clearTimeout(timer);
    };
  }, [kunci]);

  function aktifkanSuara() {
    pengumumRef.current = buatPengumum();
    setSuaraAktif(true);
    pengumumRef.current.sapa("Suara panggilan antrean aktif.").catch(() => {});
  }

  if (!kunci) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-teal-950 p-10 text-center text-white">
        <div>
          <p className="text-3xl font-bold">Layar antrean belum diatur</p>
          <p className="mt-3 text-xl text-white/80">
            Buka halaman ini sekali dengan alamat <code>/layar-antrean?kunci=…</code>
          </p>
        </div>
      </main>
    );
  }

  const t = data?.terkini;
  return (
    <main className="flex h-screen select-none flex-col overflow-hidden bg-teal-950 text-white">
      <header className="flex items-center justify-between bg-teal-900 px-10 py-5">
        <div>
          <p className="text-lg font-semibold uppercase tracking-[0.18em] text-white/70">
            {data?.kop?.kop_1 || "Pemerintah Kabupaten Purwakarta"}
          </p>
          <p className="text-3xl font-bold">{data?.kop?.kop_3 || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta"}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-5xl font-bold tabular-nums">{jam.jam}</p>
          <p className="text-lg text-white/80">{jam.tanggal}</p>
        </div>
      </header>

      <section className="grid flex-1 grid-cols-[3fr_2fr] gap-6 p-8">
        <div
          className={
            "flex flex-col items-center justify-center rounded-3xl transition-colors duration-500 " +
            (sorot ? "bg-amber-400 text-teal-950" : "bg-white text-teal-900")
          }
        >
          <p className="text-4xl font-bold uppercase tracking-widest">Nomor antrean</p>
          <p className="my-4 font-mono text-[14rem] font-black leading-none tracking-tight">
            {t?.nomor || "—"}
          </p>
          <p className="text-5xl font-bold">{t ? `Silakan ke ${t.loket}` : "Belum ada panggilan"}</p>
        </div>

        <div className="flex flex-col rounded-3xl bg-teal-900/70 p-6">
          <p className="mb-4 text-2xl font-bold uppercase tracking-widest text-white/80">Panggilan sebelumnya</p>
          <div className="flex-1 space-y-3">
            {(data?.riwayat || []).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-2xl bg-teal-800 px-6 py-4">
                <span className="font-mono text-5xl font-black">{a.nomor}</span>
                <span className="text-3xl font-semibold text-white/90">{a.loket}</span>
              </div>
            ))}
            {data && !data.riwayat?.length ? <p className="text-xl text-white/60">Belum ada.</p> : null}
          </div>
          <div className="mt-4 rounded-2xl bg-amber-400 px-6 py-4 text-teal-950">
            <p className="text-xl font-semibold">Menunggu dipanggil</p>
            <p className="text-5xl font-black">{data ? data.menunggu : "…"} orang</p>
          </div>
        </div>
      </section>

      {pesan ? (
        <div className="bg-red-700 px-10 py-3 text-xl font-semibold">{pesan}</div>
      ) : null}

      {!suaraAktif ? (
        <button
          type="button"
          onClick={aktifkanSuara}
          className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-black/70 text-white"
        >
          <VolumeX className="h-24 w-24" />
          <span className="text-4xl font-bold">Klik / sentuh layar untuk mengaktifkan suara panggilan</span>
          <span className="text-xl text-white/80">Browser hanya mengizinkan suara setelah ada klik.</span>
        </button>
      ) : (
        <div className="fixed bottom-3 right-4 flex items-center gap-2 text-sm text-white/50">
          <Volume2 className="h-4 w-4" />
          {pengumumRef.current?.adaSuaraIndonesia() ? "Suara aktif" : "Suara aktif (suara bahasa Indonesia tidak ditemukan)"}
        </div>
      )}
    </main>
  );
}

function useJam() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return {
    jam: new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: TZ,
      hour12: false,
    }).format(now),
    tanggal: new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: TZ,
    }).format(now),
  };
}
