import jsPDF from "jspdf";

const LEBAR = 210;
const KIRI = 14;
const KANAN = 196;

function garis(pdf, y) {
  pdf.setDrawColor(120, 130, 140);
  pdf.setLineWidth(0.5);
  pdf.line(KIRI, y, KANAN, y);
}

function tabel(pdf, { x, y, lebar, header, rows }) {
  const tinggi = 6;
  const total = lebar.reduce((a, b) => a + b, 0);
  let posisi = y;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setFillColor(238, 242, 245);
  pdf.rect(x, posisi, total, tinggi, "F");
  let cx = x;
  header.forEach((h, i) => {
    pdf.text(String(h), cx + 1.5, posisi + 4);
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
      pdf.rect(x, posisi, total, tinggi, "F");
    }
    let px = x;
    r.forEach((c, i) => {
      const teks = String(c ?? "");
      const maks = Math.max(4, Math.floor(lebar[i] / 1.75));
      pdf.text(teks.length > maks ? `${teks.slice(0, maks - 1)}.` : teks, px + 1.5, posisi + 4);
      px += lebar[i];
    });
    pdf.setDrawColor(226, 230, 234);
    pdf.line(x, posisi + tinggi, x + total, posisi + tinggi);
    posisi += tinggi;
  });

  return posisi;
}

/** Bukti evaluasi pemantapan mutu bulanan (PM 1.6). */
export function unduhRekapPmi({ kop, periode, perBagian, perTes, tindakan }) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = 16;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(kop?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA", LEBAR / 2, y, { align: "center" });
  y += 4.5;
  pdf.setFontSize(11);
  pdf.text(kop?.kop_2 || "DINAS KESEHATAN", LEBAR / 2, y, { align: "center" });
  y += 4.5;
  pdf.setFontSize(11);
  pdf.text(
    kop?.kop_3 || "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA",
    LEBAR / 2,
    y,
    { align: "center" }
  );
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
  pdf.text("REKAP PEMANTAPAN MUTU INTERNAL (PMI)", LEBAR / 2, y, { align: "center" });
  y += 5;
  pdf.setFontSize(9);
  pdf.text(`Periode: ${periode}`, LEBAR / 2, y, { align: "center" });
  y += 8;

  pdf.setFontSize(8.5);
  pdf.text("A. Rekap per bagian", KIRI, y);
  y += 4;
  y = tabel(pdf, {
    x: KIRI,
    y,
    lebar: [60, 22, 26, 26, 26, 22],
    header: ["Bagian", "Run", "Diterima", "% Diterima", "Ditolak", "% Ditolak"],
    rows: perBagian.map((b) => [
      b.bagian,
      b.run,
      b.diterima,
      `${b.persenDiterima}%`,
      b.ditolak,
      `${b.persenDitolak}%`,
    ]),
  });
  y += 7;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text("B. Rekap per pemeriksaan", KIRI, y);
  y += 4;
  y = tabel(pdf, {
    x: KIRI,
    y,
    lebar: [52, 30, 13, 20, 20, 33, 14],
    header: ["Pemeriksaan", "Bagian", "Run", "% Diterima", "% Ditolak", "Aturan tersering", "Tindakan"],
    rows: perTes.map((t) => [
      t.nama,
      t.bagian,
      t.run,
      `${t.persenDiterima}%`,
      `${t.persenDitolak}%`,
      t.aturan || "-",
      t.tindakanTerbuka,
    ]),
  });
  y += 7;

  if (tindakan.length) {
    if (y > 240) {
      pdf.addPage();
      y = 20;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.text("C. Tindakan perbaikan terbuka", KIRI, y);
    y += 4;
    y = tabel(pdf, {
      x: KIRI,
      y,
      lebar: [22, 22, 88, 50],
      header: ["Tanggal", "Sumber", "Masalah", "Petugas"],
      rows: tindakan.map((t) => [t.tanggal, t.sumber, t.masalah, t.petugas]),
    });
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(110, 118, 126);
  pdf.text(
    `Dicetak ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} - LIS UPTD Labkes Purwakarta`,
    KIRI,
    285
  );
  pdf.setTextColor(20, 24, 28);

  pdf.save(`rekap-pmi_${String(periode).replace(/[^\w-]/g, "")}.pdf`);
}