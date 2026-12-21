import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { cetakElemenPdfQz, printerQzUntuk } from "@/lib/qz-tray";

/**
 * Area cetak: hanya isinya yang tampil di dialog cetak browser, ATAU langsung dikirim
 * tanpa dialog ke printer target bila QZ Tray aktif & printer dipetakan untuk `jenis`.
 *
 * `jenis`: "dokumen" (A4: hasil, persetujuan, surat) | "label" (Zebra) | "kuitansi" (LQ-590II) | "antrean".
 * `cetakQz`: opsional `async (namaPrinter) => boolean` — bila mengembalikan `true` berarti
 *            cetakan RAW (mis. ZPL / ESC/P2) sudah dikirim; `false` melanjutkan cetak PDF QZ Tray.
 */
export function PrintArea({
  aktif,
  onSelesai,
  page = "A4",
  jenis = "dokumen",
  cetakQz,
  children,
}) {
  const selesaiRef = useRef(onSelesai);
  selesaiRef.current = onSelesai;
  const cetakQzRef = useRef(cetakQz);
  cetakQzRef.current = cetakQz;
  const rootRef = useRef(null);
  const [tangkapOffscreen, setTangkapOffscreen] = useState(false);

  useEffect(() => {
    if (!aktif) {
      setTangkapOffscreen(false);
      return undefined;
    }

    let batal = false;
    let timerBrowser = null;
    const selesaiBrowser = () => selesaiRef.current?.();

    function bukaDialogBrowser() {
      if (batal) return;
      setTangkapOffscreen(false);
      window.addEventListener("afterprint", selesaiBrowser);
      timerBrowser = setTimeout(() => {
        if (!batal) window.print();
      }, 200);
    }

    const printer = printerQzUntuk(jenis);
    if (!printer) {
      bukaDialogBrowser();
      return () => {
        batal = true;
        clearTimeout(timerBrowser);
        window.removeEventListener("afterprint", selesaiBrowser);
      };
    }

    // Coba cetak langsung lewat QZ Tray; jika QZ Tray mati/gagal, otomatis fallback ke browser.
    (async () => {
      try {
        if (typeof cetakQzRef.current === "function") {
          const ditangani = await cetakQzRef.current(printer);
          if (ditangani) {
            if (!batal) {
              toast.success(`Dicetak langsung ke ${printer}`);
              selesaiRef.current?.();
            }
            return;
          }
        }

        // Mode PDF pixel via QZ Tray (mis. A4 ke Epson L3210): pasang sementara di luar layar
        // agar html2canvas bisa menangkap tampilan asli penuh.
        if (!batal) setTangkapOffscreen(true);
        await new Promise((r) => setTimeout(r, 140));
        if (batal || !rootRef.current) return;

        await cetakElemenPdfQz(printer, rootRef.current, { page });
        if (!batal) {
          setTangkapOffscreen(false);
          toast.success(`Dicetak langsung ke ${printer}`);
          selesaiRef.current?.();
        }
      } catch (err) {
        if (batal) return;
        setTangkapOffscreen(false);
        toast.warning(
          `QZ Tray (${printer}) tidak merespons — beralih ke dialog cetak browser. (${err?.message || "gagal terhubung"})`,
        );
        bukaDialogBrowser();
      }
    })();

    return () => {
      batal = true;
      clearTimeout(timerBrowser);
      window.removeEventListener("afterprint", selesaiBrowser);
    };
  }, [aktif, jenis, page]);

  if (!aktif || typeof document === "undefined") return null;

  const lebarCapture =
    page === "A4" ? "210mm" : page === "A5" ? "148mm" : "auto";

  return createPortal(
    <div
      ref={rootRef}
      className={
        tangkapOffscreen ? "print-root print-root-capture" : "print-root"
      }
    >
      <style>{`@media screen {
  .print-root { display: none; }
  .print-root.print-root-capture {
    display: block !important;
    position: fixed !important;
    left: -10000px !important;
    top: 0 !important;
    width: ${lebarCapture};
    background: #ffffff !important;
    z-index: -1;
  }
}
@media print {
  html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
  body > *:not(.print-root) { display: none !important; }
  .print-root { display: block !important; position: static !important; width: 100%; background: #fff; }
  @page { size: ${page}; margin: ${page === "A4" ? "12mm" : "0"}; }
}`}</style>
      {children}
    </div>,
    document.body,
  );
}
