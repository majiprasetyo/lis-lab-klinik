import html2canvas from "html2canvas";

/**
 * html2canvas dengan perbaikan posisi teks.
 *
 * html2canvas 1.4 mengukur garis dasar (baseline) font dengan menyisipkan <span> dan <img> contoh
 * (GIF 1×1 di bawah) ke dokumen ASLI, lalu memakai `img.offsetTop - span.offsetTop`. Preflight
 * Tailwind (`img { display: block }`) memindahkan <img> itu ke baris baru, sehingga baseline terlalu
 * besar dan semua teks di PDF/gambar tergambar terlalu rendah — menimpa garis tabel dan garis tanda
 * tangan. Aturan di bawah hanya mengenai <img> contoh tersebut; tampilan aplikasi tidak berubah.
 */
const GAMBAR_CONTOH_HTML2CANVAS =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function pasangPerbaikanBaseline() {
  if (document.getElementById("perbaikan-baseline-html2canvas")) return;
  const gaya = document.createElement("style");
  gaya.id = "perbaikan-baseline-html2canvas";
  gaya.textContent = `img[src="${GAMBAR_CONTOH_HTML2CANVAS}"] { display: inline !important; }`;
  document.head.appendChild(gaya);
}

export function html2canvasRapi(node, opsi) {
  pasangPerbaikanBaseline();
  return html2canvas(node, opsi);
}
