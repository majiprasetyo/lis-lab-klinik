import { useEffect, useRef } from "react";

/**
 * Area cetak: hanya isinya yang tampil di dialog cetak.
 * `page` diisi ukuran kertas, misal "50mm 25mm" atau "A4".
 */
export function PrintArea({ aktif, onSelesai, page = "A4", children }) {
  const selesaiRef = useRef(onSelesai);
  selesaiRef.current = onSelesai;

  useEffect(() => {
    if (!aktif) return;
    const t = setTimeout(() => window.print(), 200);
    const selesai = () => selesaiRef.current?.();
    window.addEventListener("afterprint", selesai);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", selesai);
    };
  }, [aktif]);

  if (!aktif) return null;

  return (
    <div className="print-root">
      <style>{`@media print {
  body * { visibility: hidden !important; }
  .print-root, .print-root * { visibility: visible !important; }
  .print-root { position: absolute; left: 0; top: 0; width: 100%; background: #fff; }
  @page { size: ${page}; margin: ${page === "A4" ? "12mm" : "0"}; }
}`}</style>
      {children}
    </div>
  );
}