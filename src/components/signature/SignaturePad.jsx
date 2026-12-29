import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { cn } from "@/lib/utils";

/** Panjang goresan & lebar bidang minimum agar coretan dianggap tanda tangan. */
const MIN_PANJANG = 80;
const MIN_LEBAR = 30;

function goresanKosong() {
  return { w: 0, h: 0, garis: [], panjang: 0, minX: Infinity, maxX: -Infinity };
}

function statusGoresan(g) {
  return {
    kosong: g.panjang === 0,
    cukup: g.panjang >= MIN_PANJANG && g.maxX - g.minX >= MIN_LEBAR,
  };
}

/** Titik goresan dipindah ke bidang w × h: proporsi tetap, di tengah, tidak pernah dibesarkan. */
function sesuaiBidang(g, w, h) {
  if (!g.garis.length || !g.w || !g.h) return [];
  const skala = Math.min(1, w / g.w, h / g.h);
  const dx = (w - g.w * skala) / 2;
  const dy = (h - g.h * skala) / 2;
  return g.garis.map((garis) => garis.map((p) => ({ x: p.x * skala + dx, y: p.y * skala + dy })));
}

function gayaPena(ctx, tebal) {
  ctx.lineWidth = tebal;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0f172a";
}

function lukis(ctx, w, h, daftarGaris, tebal) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  gayaPena(ctx, tebal);
  daftarGaris.forEach((garis) => {
    if (garis.length < 2) return;
    ctx.beginPath();
    garis.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  });
}

/** PNG dipotong pas di sekitar goresan agar tetap terbaca saat dicetak kecil. */
function eksporBlob(g) {
  const titik = g.garis.filter((garis) => garis.length > 1).flat();
  if (!titik.length) return Promise.resolve(null);
  const tepi = 12;
  const batas = titik.reduce(
    (b, p) => ({
      x1: Math.min(b.x1, p.x),
      y1: Math.min(b.y1, p.y),
      x2: Math.max(b.x2, p.x),
      y2: Math.max(b.y2, p.y),
    }),
    { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity }
  );
  const w = batas.x2 - batas.x1 + tepi * 2;
  const h = batas.y2 - batas.y1 + tepi * 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * 2);
  canvas.height = Math.ceil(h * 2);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const geser = g.garis.map((garis) =>
    garis.map((p) => ({ x: p.x - batas.x1 + tepi, y: p.y - batas.y1 + tepi }))
  );
  // Tebal garis mengikuti ukuran goresan supaya tidak menipis saat gambar diperkecil.
  lukis(ctx, w, h, geser, Math.max(2.2, Math.min(6, w / 110)));
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/**
 * Kanvas tanda tangan; hasil diekspor sebagai PNG (Blob).
 *
 * Catatan penting: JANGAN bungkus komponen ini dengan <label>. Klik (pointerup mouse) di
 * dalam label diteruskan browser ke kontrol pertama label — tombol "Hapus" — sehingga
 * goresan mouse langsung terhapus. Di layar sentuh gejalanya tidak muncul.
 *
 * Props:
 *  - height: tinggi kanvas (px) saat mode ringkas (fill = false)
 *  - fill: kanvas mengisi seluruh tinggi kontainer induk (mode 1 layar penuh)
 *  - awal: goresan awal dari ref.ambilGoresan() (saat pindah ke/dari mode layar penuh)
 *  - terbalik: induk kanvas diputar 180° (layar menghadap pasien) — koordinat ikut dibalik
 *  - onUbah({ cukup, kosong }): dipanggil setiap isi kanvas berubah
 */
export const SignaturePad = forwardRef(function SignaturePad(
  {
    height = 170,
    fill = false,
    awal = null,
    terbalik = false,
    onUbah,
    labelId,
    className,
  },
  ref
) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const menggambar = useRef(false);
  // Goresan asli + ukuran bidang saat digores. Kanvas selalu digambar ulang dari sini, sehingga
  // tidak hilang, buram, atau makin kecil walau layar diputar berkali-kali.
  const isi = useRef(awal || goresanKosong());
  const ukuranRef = useRef({ w: 0, h: 0 });
  const sesuaikanRef = useRef(() => {});
  const onUbahRef = useRef(onUbah);
  onUbahRef.current = onUbah;
  const [status, setStatus] = useState(() => statusGoresan(isi.current));
  const { kosong, cukup } = status;
  const tebal = fill ? 3 : 2.2;

  function laporkan() {
    const s = statusGoresan(isi.current);
    setStatus(s);
    onUbahRef.current?.(s);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    function sesuaikan() {
      if (menggambar.current) return;
      const rect = { w: canvas.clientWidth || 320, h: fill ? canvas.clientHeight : height };
      if (rect.w < 20 || rect.h < 20) return;
      if (rect.w === ukuranRef.current.w && rect.h === ukuranRef.current.h) return;
      const ratio = window.devicePixelRatio || 1;
      ukuranRef.current = rect;
      canvas.width = Math.round(rect.w * ratio);
      canvas.height = Math.round(rect.h * ratio);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      lukis(ctx, rect.w, rect.h, sesuaiBidang(isi.current, rect.w, rect.h), tebal);
    }

    sesuaikanRef.current = sesuaikan;
    ukuranRef.current = { w: 0, h: 0 };
    sesuaikan();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(sesuaikan);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [height, fill, tebal]);

  /** Koordinat di dalam bidang gambar (tanpa garis tepi kanvas). */
  function posisi(e) {
    const c = canvasRef.current;
    const rect = c.getBoundingClientRect();
    const x = terbalik ? rect.right - e.clientX : e.clientX - rect.left;
    const y = terbalik ? rect.bottom - e.clientY : e.clientY - rect.top;
    return { x: x - c.clientLeft, y: y - c.clientTop };
  }

  function mulai(e) {
    e.preventDefault();
    if (menggambar.current) return;
    canvasRef.current.setPointerCapture?.(e.pointerId);
    const { w, h } = ukuranRef.current;
    // Goresan baru memakai ukuran bidang sekarang; goresan lama ikut disesuaikan.
    isi.current = { ...isi.current, w, h, garis: sesuaiBidang(isi.current, w, h) };
    isi.current.garis.push([posisi(e)]);
    menggambar.current = true;
  }

  function gerak(e) {
    if (!menggambar.current) return;
    const g = isi.current;
    const garis = g.garis[g.garis.length - 1];
    const a = garis[garis.length - 1];
    const p = posisi(e);
    garis.push(p);
    g.panjang += Math.hypot(p.x - a.x, p.y - a.y);
    g.minX = Math.min(g.minX, p.x);
    g.maxX = Math.max(g.maxX, p.x);
    const ctx = canvasRef.current.getContext("2d");
    gayaPena(ctx, tebal);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function berhenti() {
    if (!menggambar.current) return;
    menggambar.current = false;
    laporkan();
    // Layar mungkin berubah ukuran selagi digores.
    sesuaikanRef.current();
  }

  function bersihkan() {
    isi.current = goresanKosong();
    const { w, h } = ukuranRef.current;
    lukis(canvasRef.current.getContext("2d"), w, h, [], tebal);
    laporkan();
  }

  useImperativeHandle(ref, () => ({
    adaIsi: () => !kosong,
    cukup: () => cukup,
    bersihkan,
    ambilGoresan: () => isi.current,
    ambilBlob: () => eksporBlob(isi.current),
  }));

  return (
    <div className={cn("select-none", fill && "flex h-full min-h-0 flex-1 flex-col", className)}>
      <div className={cn("flex shrink-0 items-center justify-between", fill ? "pb-2" : "pb-1")}>
        <span
          className={cn(
            "text-muted-foreground",
            fill ? "text-[13px] font-medium" : "text-[11px]",
            !kosong && cukup && "text-emerald-700",
            !kosong && !cukup && "text-amber-700"
          )}
        >
          {kosong
            ? "Tanda tangan pada kotak di bawah"
            : cukup
              ? "Tanda tangan terekam"
              : "Coretan terlalu pendek — tanda tangani dengan lengkap"}
        </span>
        <button
          type="button"
          onClick={bersihkan}
          className={cn(
            "inline-flex items-center gap-1 rounded border border-border bg-white font-semibold hover:bg-muted",
            fill ? "px-3 py-1.5 text-[12px]" : "px-2 py-0.5 text-[11px]"
          )}
        >
          <Eraser className={fill ? "h-3.5 w-3.5" : "h-3 w-3"} />
          Hapus
        </button>
      </div>
      <div ref={boxRef} className={cn("relative", fill && "min-h-[110px] flex-1")}>
        <canvas
          ref={canvasRef}
          aria-labelledby={labelId}
          role="img"
          onPointerDown={mulai}
          onPointerMove={gerak}
          onPointerUp={berhenti}
          onPointerCancel={berhenti}
          onPointerLeave={berhenti}
          style={{ height: fill ? "100%" : height, width: "100%", touchAction: "none" }}
          className={cn(
            "block rounded-lg border bg-white",
            fill && "border-2 shadow-inner",
            !kosong && !cukup ? "border-amber-500" : "border-input"
          )}
        />
        {/* Garis bantu & teks samar: pointer-events-none agar tidak mengganggu goresan. */}
        <div
          className={cn(
            "pointer-events-none absolute border-b border-dashed border-slate-300",
            fill ? "inset-x-10 bottom-[22%]" : "inset-x-6 bottom-8"
          )}
        />
        {kosong ? (
          <span
            className={cn(
              "pointer-events-none absolute inset-x-0 text-center text-slate-300",
              fill ? "bottom-[26%] text-[17px] font-medium" : "bottom-10 text-[13px]"
            )}
          >
            Tanda tangan di sini
          </span>
        ) : null}
      </div>
    </div>
  );
});
