// Generator PDF Hasil Laboratorium A4 sisi server (Node.js + jsPDF) untuk lampiran WhatsApp.
// Tidak memerlukan browser/Chromium sehingga aman dipanggil otomatis saat validasi atau serah hasil.
import jsPDF from "jspdf";
import { auditedWrite } from "@/lib/lab.server";
import { teksHasil, urutkanItemHasil } from "@/lib/hasil";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";

const LEBAR = 210;
const KIRI = 14;
const KANAN = 196;

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tokenAcak() {
  return crypto.randomUUID().replace(/-/g, "");
}

function labelFlag(flag) {
  switch (String(flag || "").toLowerCase()) {
    case "kritis_tinggi":
      return "KRITIS (HH)";
    case "kritis_rendah":
      return "KRITIS (LL)";
    case "tinggi":
      return "H";
    case "rendah":
      return "L";
    case "abnormal":
      return "*";
    default:
      return "";
  }
}

function teksRujukan(h) {
  if (h?.rujukan_teks) return String(h.rujukan_teks);
  if (h?.rujukan_bawah != null && h?.rujukan_atas != null) {
    return `${h.rujukan_bawah} - ${h.rujukan_atas}`;
  }
  if (h?.rujukan_bawah != null) return `>= ${h.rujukan_bawah}`;
  if (h?.rujukan_atas != null) return `<= ${h.rujukan_atas}`;
  return "-";
}

function potongTeks(pdf, teks, lebarMm) {
  const s = String(teks ?? "-").replace(/\s+/g, " ").trim() || "-";
  const baris = pdf.splitTextToSize(s, lebarMm);
  return baris.length > 1 ? `${baris[0].slice(0, Math.max(1, baris[0].length - 1))}…` : baris[0];
}

async function pastikanTokenVerifikasi(base44, me, order, logs, jumlahValid) {
  const ada = logs.find((l) => l.token_verifikasi && !l.is_deleted);
  if (ada?.token_verifikasi) return ada.token_verifikasi;

  const token = tokenAcak();
  await auditedWrite(base44, {
    tabel: "PrintLog",
    aksi: "create",
    me,
    data: {
      order_id: order.id,
      no_lab: order.no_lab,
      cetak_ke: logs.length + 1,
      alasan: "Lampiran PDF WhatsApp otomatis",
      pencetak_email: me?.email || "sistem",
      waktu_cetak: new Date().toISOString(),
      token_verifikasi: token,
      jumlah_item: jumlahValid,
      status_saat_cetak: order.status || "selesai",
    },
  }).catch(() => {});
  return token;
}

/**
 * Susun berkas PDF Hasil Laboratorium (A4) untuk order tertentu dalam format base64.
 * Hanya menyertakan pemeriksaan yang sudah berstatus `divalidasi`.
 */
export async function buatPdfHasilWa(base44, { order_id, me, publicBaseUrl = "" }) {
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (!order || order.is_deleted) {
    throw new Error("Order tidak ditemukan.");
  }

  const [itemsRes, hasilRes, settingRes, logsRes] = await Promise.all([
    svc.entities.OrderItem.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { sort: "bagian", limit: 300 }
    ),
    svc.entities.Result.filter(
      { order_id: order.id, is_deleted: { $ne: true }, status: "divalidasi" },
      { sort: "-versi", limit: 400 }
    ),
    svc.entities.Setting.filter(
      { kunci: "laboratorium", is_deleted: { $ne: true } },
      { limit: 1 }
    ).catch(() => []),
    svc.entities.PrintLog.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { sort: "-waktu_cetak", limit: 20 }
    ).catch(() => []),
  ]);

  const items = daftar(itemsRes);
  const setting = daftar(settingRes)[0] || {};
  const logs = daftar(logsRes);

  const perItem = new Map();
  for (const h of daftar(hasilRes)) {
    const prev = perItem.get(h.order_item_id);
    if (!prev || (h.versi || 1) > (prev.versi || 1)) perItem.set(h.order_item_id, h);
  }

  const barisValid = urutkanItemHasil(
    items
      .filter((it) => perItem.has(it.id))
      .map((it) => ({ item: it, hasil: perItem.get(it.id) }))
  );

  if (!barisValid.length) {
    throw new Error("Belum ada hasil pemeriksaan yang divalidasi untuk dibuatkan PDF.");
  }

  const emails = [
    ...new Set(
      barisValid
        .flatMap((b) => [b.hasil?.validator_email, b.hasil?.pemeriksa_email])
        .filter(Boolean)
    ),
  ];
  const staffRows = emails.length
    ? daftar(
        await svc.entities.Staff.filter(
          { user_email: { $in: emails }, is_deleted: { $ne: true } },
          { limit: 50 }
        ).catch(() => [])
      )
    : [];
  const petaStaff = Object.fromEntries(staffRows.map((s) => [s.user_email, s]));

  const validatorEmail = barisValid.find((b) => b.hasil?.validator_email)?.hasil?.validator_email;
  const validatorStaff = validatorEmail ? petaStaff[validatorEmail] : null;
  const namaValidator = validatorStaff?.nama || validatorEmail || "-";
  const sipValidator = validatorStaff?.no_sip ? `SIP. ${validatorStaff.no_sip}` : "";
  const waktuValidTerakhir = barisValid
    .map((b) => b.hasil?.waktu_validasi)
    .filter(Boolean)
    .sort()
    .pop();

  const token = await pastikanTokenVerifikasi(base44, me, order, logs, barisValid.length);
  const urlVerifikasi = publicBaseUrl
    ? `${publicBaseUrl.replace(/\/+$/, "")}/verifikasi/${token}`
    : "";

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = 14;

  // ── Kop Laboratorium ─────────────────────────────────────────────────────
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.text(setting.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA", LEBAR / 2, y, { align: "center" });
  y += 4.2;
  pdf.setFontSize(10.5);
  pdf.text(setting.kop_2 || "DINAS KESEHATAN", LEBAR / 2, y, { align: "center" });
  y += 4.5;
  pdf.setFontSize(11.5);
  pdf.text(
    setting.kop_3 || "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA",
    LEBAR / 2,
    y,
    { align: "center" }
  );
  y += 3.8;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.8);
  if (setting.alamat) {
    pdf.text(String(setting.alamat), LEBAR / 2, y, { align: "center" });
    y += 3.5;
  }
  if (setting.telepon) {
    pdf.text(String(setting.telepon), LEBAR / 2, y, { align: "center" });
    y += 3.5;
  }
  pdf.setDrawColor(40, 50, 60);
  pdf.setLineWidth(0.7);
  pdf.line(KIRI, y + 1, KANAN, y + 1);
  pdf.setLineWidth(0.25);
  pdf.line(KIRI, y + 2, KANAN, y + 2);
  y += 7;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("LAPORAN HASIL PEMERIKSAAN LABORATORIUM", LEBAR / 2, y, { align: "center" });
  y += 6;

  // ── Identitas Pasien & Kunjungan ─────────────────────────────────────────
  const jk =
    order.jenis_kelamin === "L"
      ? "Laki-laki"
      : order.jenis_kelamin === "P"
        ? "Perempuan"
        : "-";
  const kiriInfo = [
    ["No. Lab", order.no_lab || "-"],
    ["No. RM", order.no_rm || "-"],
    ["Nama Pasien", order.nama_pasien || "-"],
    ["JK / Usia", `${jk}${order.usia_teks ? ` / ${order.usia_teks}` : ""}`],
  ];
  const kananInfo = [
    ["Tgl. Permintaan", order.tgl_permintaan ? formatTanggalWaktu(order.tgl_permintaan) : "-"],
    ["Tgl. Validasi", waktuValidTerakhir ? formatTanggalWaktu(waktuValidTerakhir) : "-"],
    ["Dokter / Pengirim", order.dokter_pengirim || order.pengirim_nama || "-"],
    ["Tgl. Lahir", order.tgl_lahir ? formatTanggal(order.tgl_lahir) : "-"],
  ];

  pdf.setDrawColor(210, 218, 226);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(KIRI, y - 3.5, KANAN - KIRI, 21, 1.5, 1.5, "FD");

  pdf.setFontSize(8.2);
  for (let i = 0; i < 4; i += 1) {
    const ry = y + i * 4.5;
    pdf.setFont("helvetica", "bold");
    pdf.text(kiriInfo[i][0], KIRI + 2, ry);
    pdf.setFont("helvetica", "normal");
    pdf.text(`: ${potongTeks(pdf, kiriInfo[i][1], 56)}`, KIRI + 24, ry);

    pdf.setFont("helvetica", "bold");
    pdf.text(kananInfo[i][0], 106, ry);
    pdf.setFont("helvetica", "normal");
    pdf.text(`: ${potongTeks(pdf, kananInfo[i][1], 58)}`, 134, ry);
  }
  y += 22;

  // ── Tabel Hasil Pemeriksaan ──────────────────────────────────────────────
  const lebarKol = [66, 34, 18, 42, 22]; // total = 182mm (14..196)
  const judulKol = ["Pemeriksaan", "Hasil", "Flag", "Nilai Rujukan", "Satuan"];

  const gambarHeaderTabel = () => {
    pdf.setFillColor(15, 118, 110);
    pdf.rect(KIRI, y, 182, 6.5, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.2);
    let cx = KIRI;
    judulKol.forEach((j, idx) => {
      pdf.text(j, cx + 1.8, y + 4.4);
      cx += lebarKol[idx];
    });
    pdf.setTextColor(15, 23, 42);
    y += 6.5;
  };

  gambarHeaderTabel();

  let bagianAktif = "";
  for (let idx = 0; idx < barisValid.length; idx += 1) {
    const { item, hasil } = barisValid[idx];
    const bagian = item.bagian || "Pemeriksaan Umum";

    if (y > 262) {
      pdf.addPage();
      y = 16;
      gambarHeaderTabel();
      bagianAktif = "";
    }

    if (bagian !== bagianAktif) {
      bagianAktif = bagian;
      pdf.setFillColor(238, 244, 248);
      pdf.rect(KIRI, y, 182, 5.8, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text(bagian.toUpperCase(), KIRI + 1.8, y + 4);
      y += 5.8;
    }

    const nilaiStr = teksHasil(hasil);
    const flagStr = labelFlag(hasil.flag);
    const rujStr = teksRujukan(hasil);
    const satStr = hasil.satuan || "-";
    const sel = [item.test_nama || item.test_kode, nilaiStr, flagStr, rujStr, satStr];

    if (idx % 2 === 1) {
      pdf.setFillColor(250, 252, 253);
      pdf.rect(KIRI, y, 182, 5.8, "F");
    }

    let px = KIRI;
    pdf.setFontSize(8);
    sel.forEach((val, colIdx) => {
      const abnormal = colIdx === 1 || colIdx === 2 ? Boolean(flagStr) : false;
      pdf.setFont("helvetica", abnormal ? "bold" : "normal");
      if (abnormal) pdf.setTextColor(185, 28, 28);
      else pdf.setTextColor(15, 23, 42);
      pdf.text(potongTeks(pdf, val, lebarKol[colIdx] - 3), px + 1.8, y + 4);
      px += lebarKol[colIdx];
    });

    pdf.setTextColor(15, 23, 42);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.2);
    pdf.line(KIRI, y + 5.8, KANAN, y + 5.8);
    y += 5.8;
  }

  // ── Pengesahan & Verifikasi ──────────────────────────────────────────────
  if (y > 246) {
    pdf.addPage();
    y = 20;
  } else {
    y += 8;
  }

  const kota = setting.kota_ttd || "Purwakarta";
  const tglCetak = formatTanggal(waktuValidTerakhir || new Date().toISOString());
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`${kota}, ${tglCetak}`, 152, y, { align: "center" });
  pdf.text("Penanggung Jawab / Validator,", 152, y + 4, { align: "center" });
  pdf.setFont("helvetica", "bold");
  pdf.text(namaValidator, 152, y + 18, { align: "center" });
  if (sipValidator) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.text(sipValidator, 152, y + 22, { align: "center" });
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.2);
  pdf.setTextColor(71, 85, 105);
  pdf.text("Dokumen hasil ini diterbitkan secara elektronik oleh LIS Labkes Purwakarta.", KIRI, y + 4);
  if (urlVerifikasi) {
    pdf.text(`Verifikasi keaslian hasil: ${urlVerifikasi}`, KIRI, y + 8.5);
  }
  pdf.text(`Kode verifikasi: ${token}`, KIRI, y + 13);

  const ab = pdf.output("arraybuffer");
  const buf = Buffer.from(ab);
  const safeNoLab = String(order.no_lab || order.id).replace(/[^A-Za-z0-9_-]/g, "_");

  return {
    base64: buf.toString("base64"),
    filename: `Hasil-Lab-${safeNoLab}.pdf`,
    byteLength: buf.length,
    token_verifikasi: token,
    url_verifikasi: urlVerifikasi,
  };
}
