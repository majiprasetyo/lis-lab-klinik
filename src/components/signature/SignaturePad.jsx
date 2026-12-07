import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Eraser } from "lucide-react";

/** Kanvas tanda tangan; hasil diekspor sebagai PNG (Blob). */
export const SignaturePad = forwardRef(function SignaturePad({ height = 170 }, ref) {
  const canvasRef = useRef(null);
  const menggambar = useRef(false);
  const [kosong, setKosong] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const lebar = canvas.getBoundingClientRect().width || 320;
    canvas.width = Math.round(lebar * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lebar, height);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
  }, [height]);

  function posisi(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function mulai(e) {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    const ctx = canvasRef.current.getContext("2d");
    const p = posisi(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    menggambar.current = true;
  }

  function gerak(e) {
    if (!menggambar.current) return;
    const ctx = canvasRef.current.getContext("2d");
    const p = posisi(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (kosong) setKosong(false);
  }

  function berhenti() {
    menggambar.current = false;
  }

  function bersihkan() {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setKosong(true);
  }

  useImperativeHandle(ref, () => ({
    adaIsi: () => !kosong,
    bersihkan,
    ambilBlob: () =>
      new Promise((resolve) => canvasRef.current.toBlob((b) => resolve(b), "image/png")),
  }));

  return (
    <div>
      <div className="flex items-center justify-between pb-1">
        <span className="text-[11px] text-muted-foreground">Tanda tangan pada kotak di bawah</span>
        <button
          type="button"
          onClick={bersihkan}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] font-semibold hover:bg-muted"
        >
          <Eraser className="h-3 w-3" />
          Hapus
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={mulai}
        onPointerMove={gerak}
        onPointerUp={berhenti}
        onPointerLeave={berhenti}
        style={{ height, width: "100%", touchAction: "none" }}
        className="rounded border border-input bg-white"
      />
    </div>
  );
});