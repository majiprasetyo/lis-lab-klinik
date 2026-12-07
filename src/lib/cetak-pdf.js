import jsPDF from "jspdf";
import { html2canvasRapi } from "./html2canvas-rapi";

const LEBAR_MM = 210;
const TINGGI_MM = 297;

/** Render satu node A4 (794px) menjadi berkas PDF A4. */
export async function unduhPdfA4(node, namaFile) {
  const canvas = await html2canvasRapi(node, {
    scale: 2,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
    windowWidth: node.scrollWidth,
    windowHeight: node.scrollHeight,
  });

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const tinggiPenuh = (canvas.height * LEBAR_MM) / canvas.width;

  if (tinggiPenuh <= TINGGI_MM) {
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      LEBAR_MM,
      tinggiPenuh
    );
    pdf.save(namaFile);
    return;
  }

  // Potong menjadi beberapa halaman A4.
  const tinggiPotong = Math.floor((canvas.width * TINGGI_MM) / LEBAR_MM);
  let posisi = 0;
  let halaman = 0;
  while (posisi < canvas.height) {
    const tinggi = Math.min(tinggiPotong, canvas.height - posisi);
    const potong = document.createElement("canvas");
    potong.width = canvas.width;
    potong.height = tinggi;
    potong
      .getContext("2d")
      .drawImage(canvas, 0, posisi, canvas.width, tinggi, 0, 0, canvas.width, tinggi);
    if (halaman > 0) pdf.addPage();
    pdf.addImage(
      potong.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      LEBAR_MM,
      (tinggi * LEBAR_MM) / canvas.width
    );
    posisi += tinggi;
    halaman += 1;
  }
  pdf.save(namaFile);
}