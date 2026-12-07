import jsPDF from "jspdf";
import { html2canvasRapi } from "./html2canvas-rapi";

/** Unduh node apa pun (mis. grafik) menjadi PNG atau PDF lanskap. */
export async function unduhGambar(node, nama, jenis = "png") {
  if (!node) return;
  const canvas = await html2canvasRapi(node, {
    scale: 2,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
  });

  if (jenis === "pdf") {
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
    const lebar = 297;
    const tinggi = (canvas.height * lebar) / canvas.width;
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      lebar,
      Math.min(tinggi, 210)
    );
    pdf.save(nama.endsWith(".pdf") ? nama : `${nama}.pdf`);
    return;
  }

  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = nama.endsWith(".png") ? nama : `${nama}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}