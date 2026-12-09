import { useMemo } from "react";
import QRCode from "qrcode";

/**
 * QR dibuat di dalam aplikasi (tanpa layanan luar): tautan verifikasi dokumen
 * tidak bocor ke pihak ketiga dan tetap muncul saat internet lambat/putus.
 * Hasilnya <img> SVG data-URI agar ikut tercetak dan terekam di PDF (html2canvas).
 */
export function svgQr(teks) {
  const { modules } = QRCode.create(String(teks), { errorCorrectionLevel: "M" });
  const n = modules.size;
  const tepi = 2;
  let jalur = "";
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (modules.get(y, x)) jalur += `M${x + tepi} ${y + tepi}h1v1h-1z`;
    }
  }
  const sisi = n + tepi * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sisi} ${sisi}" ` +
    `width="${sisi * 8}" height="${sisi * 8}" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${jalur}"/></svg>`
  );
}

export function QrVerifikasi({ teks, className, alt }) {
  const src = useMemo(() => {
    if (!teks) return "";
    try {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgQr(teks))}`;
    } catch {
      return "";
    }
  }, [teks]);

  if (!src) return null;
  return <img className={className} src={src} alt={alt || "QR verifikasi"} />;
}
