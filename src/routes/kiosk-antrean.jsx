import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LayarMemuat } from "@/components/common/LayarMemuat";
import { Loader2, Printer, Ticket } from "lucide-react";
import { PrintArea } from "@/components/common/PrintArea";
import { ambilNomorAntreanFn } from "@/lib/server-fns";
import { kunciPerangkat } from "@/lib/antrean";
import { formatTanggal, formatJam } from "@/lib/format";

// Kiosk ambil nomor antrean pendaftaran (layar sentuh di depan). Tanpa login: perangkat dibuka sekali
// dengan alamat /kiosk-antrean?kunci=<ANTREAN_KUNCI_PERANGKAT>. Lebar kertas thermal: ?kertas=58 atau 80.
export const Route = createFileRoute("/kiosk-antrean")({
  ssr: false,
  pendingComponent: LayarMemuat,
  component: KioskAntrean,
  head: () => ({ meta: [{ title: "Ambil Nomor Antrean · Labkes Purwakarta" }] }),
});

const KERTAS_STORAGE = "lis-antrean-kertas";

function lebarKertas() {
  const url = new URL(window.location.href);
  const k = url.searchParams.get("kertas");
  if (k === "58" || k === "80") window.localStorage.setItem(KERTAS_STORAGE, k);
  return window.localStorage.getItem(KERTAS_STORAGE) === "58" ? 58 : 80;
}

function KioskAntrean() {
  const [kunci] = useState(() => kunciPerangkat());
  const [kertas] = useState(() => lebarKertas());
  const [tiket, setTiket] = useState(null);
  const [cetak, setCetak] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState("");
  const kembaliRef = useRef(null);

  useEffect(() => () => clearTimeout(kembaliRef.current), []);

  async function ambil() {
    if (busy) return;
    setBusy(true);
    setPesan("");
    clearTimeout(kembaliRef.current);
    try {
      const t = await ambilNomorAntreanFn({ data: { kunci } });
      setTiket(t);
      setCetak(true);
      kembaliRef.current = setTimeout(() => setTiket(null), 10000);
    } catch (e) {
      setPesan(e?.message || "Gagal mengambil nomor. Silakan hubungi petugas.");
    } finally {
      setBusy(false);
    }
  }

  if (!kunci) {
    return (
      <Layar>
        <div className="max-w-xl rounded-xl bg-white/10 p-8 text-center">
          <p className="text-2xl font-bold">Kiosk belum diatur</p>
          <p className="mt-3 text-lg text-white/80">
            Buka halaman ini sekali dengan alamat yang berisi kunci perangkat:
            <br />
            <code className="text-base">/kiosk-antrean?kunci=…</code>
          </p>
        </div>
      </Layar>
    );
  }

  return (
    <>
      <Layar kop={tiket?.kop}>
        {tiket ? (
          <div className="flex flex-col items-center text-center">
            <p className="text-2xl font-semibold text-white/80">Nomor antrean Anda</p>
            <p className="mt-2 font-mono text-[10rem] font-black leading-none tracking-tight">
              {tiket.nomor}
            </p>
            <p className="mt-4 text-2xl">
              {tiket.menunggu_di_depan > 0
                ? `${tiket.menunggu_di_depan} antrean di depan Anda`
                : "Anda antrean berikutnya"}
            </p>
            <p className="mt-6 flex items-center gap-2 text-xl text-white/80">
              <Printer className="h-6 w-6" /> Silakan ambil tiket Anda, lalu tunggu dipanggil di layar.
            </p>
            <button
              type="button"
              onClick={() => setTiket(null)}
              className="mt-10 rounded-xl border-2 border-white/60 px-8 py-3 text-xl font-semibold hover:bg-white/10"
            >
              Selesai
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <p className="text-3xl font-semibold">Selamat datang</p>
            <p className="mt-2 text-xl text-white/80">
              Sentuh tombol di bawah untuk mengambil nomor antrean.
            </p>
            <button
              type="button"
              onClick={ambil}
              disabled={busy}
              className="mt-10 flex min-w-[28rem] flex-col items-center gap-3 rounded-3xl bg-white px-16 py-12 text-teal-800 shadow-2xl transition active:scale-95 disabled:opacity-70"
            >
              {busy ? <Loader2 className="h-20 w-20 animate-spin" /> : <Ticket className="h-20 w-20" />}
              <span className="text-5xl font-black">AMBIL NOMOR</span>
              <span className="text-2xl font-semibold">Pendaftaran Laboratorium</span>
            </button>
            {pesan ? (
              <p className="mt-8 max-w-xl rounded-xl bg-red-600/90 px-6 py-4 text-xl font-semibold">
                {pesan}
              </p>
            ) : null}
          </div>
        )}
      </Layar>
      <PrintArea
        aktif={cetak && !!tiket}
        onSelesai={() => setCetak(false)}
        page={kertas === 58 ? "58mm 60mm" : "80mm 70mm"}
      >
        {tiket ? (
          <div className="hidden print:block">
            <TiketCetak tiket={tiket} kertas={kertas} />
          </div>
        ) : null}
      </PrintArea>
    </>
  );
}

function Layar({ kop, children }) {
  return (
    <main className="flex min-h-screen select-none flex-col bg-gradient-to-br from-teal-800 to-teal-950 text-white print:hidden">
      <header className="px-10 py-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">
          {kop?.kop_1 || "Pemerintah Kabupaten Purwakarta"}
        </p>
        <p className="text-2xl font-bold">
          {kop?.kop_3 || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta"}
        </p>
      </header>
      <section className="flex flex-1 items-center justify-center px-6 pb-16">{children}</section>
    </main>
  );
}

function TiketCetak({ tiket, kertas }) {
  const lebar = kertas === 58 ? "54mm" : "72mm";
  return (
    <div
      style={{
        width: lebar,
        fontFamily: "Arial, sans-serif",
        color: "#000",
        padding: "2mm 0",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: kertas === 58 ? "9pt" : "10pt", fontWeight: 700, lineHeight: 1.2 }}>
        {tiket.kop?.kop_3 || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta"}
      </div>
      {tiket.kop?.alamat ? <div style={{ fontSize: "7pt", lineHeight: 1.2 }}>{tiket.kop.alamat}</div> : null}
      <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />
      <div style={{ fontSize: "9pt" }}>NOMOR ANTREAN PENDAFTARAN</div>
      <div style={{ fontSize: kertas === 58 ? "32pt" : "40pt", fontWeight: 900, lineHeight: 1.1 }}>
        {tiket.nomor}
      </div>
      <div style={{ fontSize: "8pt", marginTop: "1mm" }}>
        {tiket.menunggu_di_depan > 0
          ? `${tiket.menunggu_di_depan} antrean di depan Anda`
          : "Antrean berikutnya"}
      </div>
      <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />
      <div style={{ fontSize: "8pt" }}>
        {formatTanggal(tiket.waktu_ambil)} · {formatJam(tiket.waktu_ambil)}
      </div>
      <div style={{ fontSize: "8pt", marginTop: "1mm" }}>Mohon menunggu nomor Anda dipanggil.</div>
    </div>
  );
}
