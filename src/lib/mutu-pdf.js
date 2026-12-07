import jsPDF from "jspdf";

const LEBAR = 210;
const KIRI = 14;
const KANAN = 196;
const ISI = KANAN - KIRI;

function garis(pdf, y) {
  pdf.setDrawColor(120, 130, 140);
  pdf.setLineWidth(0.5);
  pdf.line(KIRI, y, KANAN, y);
}

function tulisTabel(pdf, { y, lebar, header, rows }) {
  const tinggi = 6;
  const total = lebar.reduce((a, b) => a + b, 0);
  let posisi = y;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setFillColor(238, 242, 245);
  pdf.rect(KIRI, posisi, total, tinggi, "F");
  let cx = KIRI;
  header.forEach((h, i) => {
    pdf.text(String(h ?? ""), cx + 1.5, posisi + 4);
    cx += lebar[i];
  });
  posisi += tinggi;

  pdf.setFont("helvetica", "normal");
  rows.forEach((r, idx) => {
    if (posisi > 272) {
      pdf.addPage();
      posisi = 18;
    }
    if (idx % 2 === 1) {
      pdf.setFillColor(250, 250, 250);
      pdf.rect(KIRI, posisi, total, tinggi, "F");
    }
    let px = KIRI;
    r.forEach((c, i) => {
      const teks = String(c ?? "");
      const maks = Math.max(4, Math.floor(lebar[i] / 1.75));
      pdf.text(teks.length > maks ? `${teks.slice(0, maks - 1)}.` : teks, px + 1.5, posisi + 4);
      px += lebar[i];
    });
    pdf.setDrawColor(226, 230, 234);
    pdf.line(KIRI, posisi + tinggi, KIRI + total, posisi + tinggi);
    posisi += tinggi;
  });

  return posisi;
}

/**
 * Laporan PDF berkop berisi satu atau beberapa tabel.
 * bagian: [{ judul, kolom: [{key,label}], baris: [objek], lebar?: number[] }]
 */
export function unduhTabelPdf({ kop, judul, subjudul, bagian = [], file = "laporan" }) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = 16;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(kop?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA", LEBAR / 2, y, { align: "center" });
  y += 4.5;
  pdf.setFontSize(11);
  pdf.text(kop?.kop_2 || "DINAS KESEHATAN", LEBAR / 2, y, { align: "center" });
  y += 4.5;
  pdf.text(kop?.kop_3 || "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA", LEBAR / 2, y, {
    align: "center",
  });
  y += 4;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  if (kop?.alamat) {
    pdf.text(kop.alamat, LEBAR / 2, y, { align: "center" });
    y += 3.5;
  }
  if (kop?.telepon) {
    pdf.text(kop.telepon, LEBAR / 2, y, { align: "center" });
    y += 3.5;
  }
  y += 1.5;
  garis(pdf, y);
  y += 7;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(String(judul || "").toUpperCase(), LEBAR / 2, y, { align: "center" });
  y += 5;
  if (subjudul) {
    pdf.setFontSize(9);
    pdf.text(String(subjudul), LEBAR / 2, y, { align: "center" });
    y += 6;
  }
  y += 2;

  bagian.forEach((b, i) => {
    if (y > 255) {
      pdf.addPage();
      y = 20;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.text(`${String.fromCharCode(65 + i)}. ${b.judul}`, KIRI, y);
    y += 4;
    if (!b.baris?.length) {
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(8);
      pdf.text("Tidak ada data pada periode ini.", KIRI, y + 3);
      y += 9;
      return;
    }
    const kolom = b.kolom || [];
    const lebar = b.lebar || kolom.map(() => Math.round(ISI / Math.max(1, kolom.length)));
    y = tulisTabel(pdf, {
      y,
      lebar,
      header: kolom.map((k) => k.label),
      rows: b.baris.map((row) => kolom.map((k) => row[k.key])),
    });
    y += 7;
  });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(110, 118, 126);
  pdf.text(
    `Dicetak ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} - LIS UPTD Labkes Purwakarta`,
    KIRI,
    285
  );
  pdf.setTextColor(20, 24, 28);

  pdf.save(`${String(file).replace(/[^\w-]/g, "-")}.pdf`);
}