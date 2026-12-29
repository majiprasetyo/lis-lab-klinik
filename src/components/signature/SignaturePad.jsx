import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { cn } from "@/lib/utils";

/** Panjang goresan & lebar bidang minimum agar coretan dianggap tanda tangan. */
const MIN_PANJANG = 80;
const MIN_LEBAR = 30;

/**
 * Kanvas tanda tangan; hasil diekspor sebagai PNG (Blob / data URL).
 *
 * Catatan penting: JANGAN bungkus komponen ini dengan <label>. Klik (pointerup mouse) di
 * dalam label diteruskan browser ke kontrol pertama label — tombol "Hapus" — sehingga
 * goresan mouse langsung terhapus. Di layar sentuh gejalanya tidak muncul.
 *
 * Props:
 *  - height: tinggi kanvas (px) saat mode ringkas (fill = false)
 *  - fill: kanvas mengisi seluruh tinggi kontainer induk (mode 1 layar penuh)
 *  - awal: data URL gambar awal (mis. saat pindah ke/dari mode layar penuh)
 *  - awalCukup: apakah gambar awal sudah memenuhi syarat panjang goresan
 *  - terbalik: induk kanvas diputar 180° (layar menghadap pasien) — koordinat ikut dibalik
 *  - onUbah({ cukup, kosong }): dipanggil setiap isi kanvas berubah
 */
export const SignaturePad = forwardRef(function SignaturePad(
  {
    height = 170,
    fill = false,
    awal = "",
    awalCukup = true,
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
  const titikAkhir = useRef(null);
  const ukur = useRef({ panjang: 0, minX: Infinity, maxX: -Infinity });
  const kosongRef = useRef(true);
  const pernahDibersihkanRef = useRef(false);
  const ukuranRef = useRef({ w: 0, h: 0 });
  const gambarTokenRef = useRef(0);
  const onUbahRef = useRef(onUbah);
  onUbahRef.current = onUbah;
  const [kosong, setKosong] = useState(true);
  const [cukup, setCukup] = useState(false);

  function laporkan(k, c) {
    kosongRef.current = k;
    setKosong(k);
    setCukup(c);
    onUbahRef.current?.({ kosong: k, cukup: c });
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    pernahDibersihkanRef.current = false;
    ukuranRef.current = { w: 0, h: 0 };

    function siapkanKanvas(lebarBaru, tinggiBaru, sumber, dariAwal) {
      const lebar = Math.round(lebarBaru);
      const tinggi = Math.round(tinggiBaru);
      if (lebar < 20 || tinggi < 20) return;
      if (
        Math.abs(lebar - ukuranRef.current.w) < 2 &&
        Math.abs(tinggi - ukuranRef.current.h) < 2
      ) {
        return;
      }

      const ratio = window.devicePixelRatio || 1;
      const snapshot =
        sumber ||
        (!kosongRef.current && ukuranRef.current.w > 0 ? canvas.toDataURL("image/png") : "");

      ukuranRef.current = { w: lebar, h: tinggi };
      canvas.width = Math.round(lebar * ratio);
      canvas.height = Math.round(tinggi * ratio);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, lebar, tinggi);
      ctx.lineWidth = fill ? 3 : 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";

      if (snapshot) {
        const token = ++gambarTokenRef.current;
        const img = new Image();
        img.onload = () => {
          if (gambarTokenRef.current !== token) return;
          // Pertahankan proporsi (kanvas bisa berganti ukuran saat pindah mode atau resize).
          const iw = img.width / ratio;
          const ih = img.height / ratio;
          const skala = Math.min(1, lebar / iw, tinggi / ih);
          const w = iw * skala;
          const h = ih * skala;
          ctx.drawImage(img, (lebar - w) / 2, (tinggi - h) / 2, w, h);
          if (dariAwal) {
            ukur.current = awalCukup
              ? { panjang: MIN_PANJANG, minX: 0, maxX: MIN_LEBAR }
              : { panjang: 1, minX: 0, maxX: 1 };
            laporkan(false, Boolean(awalCukup));
          }
        };
        img.src = snapshot;
      }
    }

    function ukurDanSiapkan(dariAwal = false) {
      const target = fill ? boxRef.current || canvas : canvas;
      const rect = target.getBoundingClientRect();
      const w = rect.width || 320;
      const h = fill ? rect.height || 260 : height;
      const sumber =
        dariAwal || (!pernahDibersihkanRef.current && kosongRef.current) ? awal : "";
      siapkanKanvas(w, h, sumber, Boolean(sumber));
    }

    ukurDanSiapkan(true);

    if (!fill || typeof ResizeObserver === "undefined") return undefined;
    const target = boxRef.current || canvas;
    const observer = new ResizeObserver(() => {
      if (menggambar.current) return;
      ukurDanSiapkan(false);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [height, fill, awal, awalCukup]);

  function posisi(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    if (terbalik) return { x: rect.right - e.clientX, y: rect.bottom - e.clientY };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function mulai(e) {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    const ctx = canvasRef.current.getContext("2d");
    const p = posisi(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    titikAkhir.current = p;
    menggambar.current = true;
  }

  function gerak(e) {
    if (!menggambar.current) return;
    const ctx = canvasRef.current.getContext("2d");
    const p = posisi(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const a = titikAkhir.current || p;
    const u = ukur.current;
    u.panjang += Math.hypot(p.x - a.x, p.y - a.y);
    u.minX = Math.min(u.minX, p.x);
    u.maxX = Math.max(u.maxX, p.x);
    titikAkhir.current = p;
  }

  function berhenti() {
    if (!menggambar.current) return;
    menggambar.current = false;
    const u = ukur.current;
    const c = u.panjang >= MIN_PANJANG && u.maxX - u.minX >= MIN_LEBAR;
    laporkan(u.panjang === 0, c);
  }

  function bersihkan() {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    gambarTokenRef.current += 1;
    pernahDibersihkanRef.current = true;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ukur.current = { panjang: 0, minX: Infinity, maxX: -Infinity };
    laporkan(true, false);
  }

  useImperativeHandle(ref, () => ({
    adaIsi: () => !kosong,
    cukup: () => cukup,
    bersihkan,
    ambilDataUrl: () => (kosong ? "" : canvasRef.current.toDataURL("image/png")),
    ambilBlob: () =>
      new Promise((resolve) => canvasRef.current.toBlob((b) => resolve(b), "image/png")),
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
      <div ref={boxRef} className={cn("relative", fill && "min-h-[200px] flex-1")}>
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
