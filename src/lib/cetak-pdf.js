import jsPDF from "jspdf";
import { html2canvasRapi } from "./html2canvas-rapi";

const LEBAR_MM = 210;
const TINGGI_MM = 297;

/** Gambar satu node ke dokumen PDF (dipotong per halaman A4 bila terlalu panjang). */
async function tambahNode(pdf, node, halamanBaru) {
  const canvas = await html2canvasRapi(node, {
    scale: 2,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
    windowWidth: node.scrollWidth,
    windowHeight: node.scrollHeight,
  });

  const tinggiPotong = Math.floor((canvas.width * TINGGI_MM) / LEBAR_MM);
  let posisi = 0;
  let pertama = true;
  while (posisi < canvas.height) {
    const tinggi = Math.min(tinggiPotong, canvas.height - posisi);
    let gambar = canvas;
    if (posisi > 0 || tinggi < canvas.height) {
      gambar = document.createElement("canvas");
      gambar.width = canvas.width;
      gambar.height = tinggi;
      gambar
        .getContext("2d")
        .drawImage(canvas, 0, posisi, canvas.width, tinggi, 0, 0, canvas.width, tinggi);
    }
    if (halamanBaru || !pertama) pdf.addPage();
    pdf.addImage(
      gambar.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      LEBAR_MM,
      (tinggi * LEBAR_MM) / canvas.width
    );
    posisi += tinggi;
    pertama = false;
  }
}

/** Render satu node A4 (794px) menjadi berkas PDF A4. */
export async function unduhPdfA4(node, namaFile) {
  return unduhPdfA4Banyak([node], namaFile);
}

/** Gabungkan beberapa node A4 (mis. surat semua peserta MCU) menjadi satu PDF; tiap node mulai di halaman baru. */
export async function unduhPdfA4Banyak(nodes, namaFile, onProgres) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  for (let i = 0; i < nodes.length; i += 1) {
    await tambahNode(pdf, nodes[i], i > 0);
    onProgres?.(i + 1, nodes.length);
  }
  pdf.save(namaFile);
}
