// Pembentuk perintah RAW ZPL II untuk printer label Zebra ZD230 (203 dpi = 8 dot/mm, 50 × 25 mm).
// Mengikuti Pengaturan Barcode Label per komputer (isi, lebar modul, tinggi) sehingga hasil
// pindai identik dengan LabelPrint HTML dan bridge LIS.
import { formatTanggal } from "@/lib/format";
import { namaBersapaan } from "@/lib/pasien";
import {
  DOT_PER_MM,
  LEBAR_LABEL_DOT,
  bacaPengaturanBarcode,
  isiBarcode,
  nomorTabung,
  ukuranBarcode,
} from "@/lib/barcode-label";

const TINGGI_LABEL_DOT = 25 * DOT_PER_MM; // 200 dot

/** Bersihkan karakter kontrol ZPL (^ dan ~) serta non-ASCII agar sintaks ZPL tidak rusak. */
function amanZpl(teks, maks = 60) {
  return String(teks || "")
    .replace(/[\^~]/g, " ")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maks);
}

/**
 * Buat kode ZPL II untuk satu atau beberapa label spesimen 50 × 25 mm (203 dpi).
 * @param {object} p
 * @param {object} p.order data order
 * @param {Array} p.specimens daftar spesimen yang akan dicetak
 * @param {Array} [p.semua] seluruh spesimen order (untuk nomor tabung yang konsisten)
 * @param {object} [p.pengaturan] override pengaturan barcode (untuk uji cetak)
 * @param {string} [p.catatan] catatan tambahan (untuk label uji)
 */
export function buatLabelZpl({
  order,
  specimens = [],
  semua = [],
  pengaturan,
  catatan,
} = {}) {
  const p = pengaturan || bacaPengaturanBarcode();
  const daftarOrder = [...semua];
  specimens.forEach((s) => {
    if (!daftarOrder.some((x) => x.barcode === s.barcode)) daftarOrder.push(s);
  });

  const nama = amanZpl(namaBersapaan(order) || order?.nama_pasien || "", 28);
  const noLab = amanZpl(order?.no_lab || "", 20);
  const noRm = amanZpl(order?.no_rm || "", 14);
  const jk =
    order?.jenis_kelamin === "P"
      ? "P"
      : order?.jenis_kelamin === "L"
        ? "L"
        : "";
  const lahir = order?.tgl_lahir ? formatTanggal(order.tgl_lahir) : "";
  const tgl = order?.tgl_permintaan ? formatTanggal(order.tgl_permintaan) : "";
  const cito = order?.prioritas === "cito";

  const tinggiDot = Math.max(
    48,
    Math.min(120, Math.round((p.tinggi || 10) * DOT_PER_MM)),
  );

  const blok = specimens.map((s) => {
    const isi = amanZpl(isiBarcode(s, { isi: p.isi, semua: daftarOrder }), 32);
    // Pastikan lebar modul muat pada lebar label 400 dot dengan zona sepi kiri/kanan minimal 24 dot.
    let modul = p.modul || 2;
    while (
      modul > 1 &&
      ukuranBarcode(isi, modul).lebarDot > LEBAR_LABEL_DOT - 48
    ) {
      modul -= 1;
    }
    const { lebarDot } = ukuranBarcode(isi, modul);
    const xBarcode = Math.max(16, Math.floor((LEBAR_LABEL_DOT - lebarDot) / 2));

    const jenis = amanZpl(s.jenis_spesimen || "", 22);
    const n = nomorTabung(s, daftarOrder);
    const tabung =
      daftarOrder.length > 1 && n ? ` #${n}/${daftarOrder.length}` : "";
    const barisBawah = amanZpl(catatan || `${isi}  ${jenis}${tabung}`, 38);
    const metaPasien = amanZpl(
      [noRm, jk, lahir].filter(Boolean).join(" · "),
      34,
    );

    // Posisi Y (total 200 dot):
    // 08..28 : No. Lab + CITO + tanggal
    // 30..50 : Nama pasien
    // 52..68 : No. RM · JK · Tgl lahir
    // 74..(74+tinggiDot) : Barcode Code 128
    // 176..194 : Teks isi barcode & jenis spesimen
    const yBarcode = tinggiDot > 96 ? 68 : 74;
    const yFooter = Math.min(180, yBarcode + tinggiDot + 4);

    const baris = [
      "^XA",
      "^CI28",
      `^PW${LEBAR_LABEL_DOT}`,
      `^LL${TINGGI_LABEL_DOT}`,
      "^LH0,0",
      // Baris 1: No. Lab (kiri) + CITO (kotak hitam) + Tanggal (kanan)
      `^FO14,8^A0N,20,18^FD${noLab}^FS`,
      ...(cito
        ? ["^FO206,6^GB56,22,22^FS", "^FO210,9^FR^A0N,18,18^FDCITO^FS"]
        : []),
      `^FO268,10^A0N,16,15^FB118,1,0,R^FD${tgl}^FS`,
      // Baris 2: Nama pasien
      `^FO14,30^A0N,20,19^FD${nama}^FS`,
      // Baris 3: No. RM · JK · Tgl lahir
      `^FO14,52^A0N,16,15^FD${metaPasien}^FS`,
      // Baris 4: Barcode Code 128 murni (auto-subset C untuk angka)
      `^FO${xBarcode},${yBarcode}^BY${modul},2,${tinggiDot}^BCN,${tinggiDot},N,N,N^FD${isi}^FS`,
      // Baris 5: Kode + jenis spesimen
      `^FO14,${yFooter}^A0N,16,15^FB372,1,0,C^FD${barisBawah}^FS`,
      "^XZ",
    ];
    return baris.join("\n");
  });

  return blok.join("\n");
}
