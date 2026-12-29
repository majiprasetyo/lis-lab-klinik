// Pembentuk perintah RAW ESC/P2 untuk printer dot matrix 24-pin Epson LQ-590II.
// Dirancang agar cetak kuitansi cepat & menembus kertas karbon rangkap, dengan logo lab
// di bagian atas (tanpa QR grafis yang memperlambat dot matrix).
import { formatTanggal, formatTanggalWaktu, rupiah } from "@/lib/format";
import {
  labelJenis,
  labelMetode,
  labelSalinan,
  namaKasirCetak,
  terbilangKapital,
} from "@/lib/kasir";
import { LABEL_PENJAMIN } from "@/lib/fktp-mitra";

const ESC = 0x1b;
const LF = 0x0a;
const CR = 0x0d;
const FF = 0x0c;

// Kertas continuous form 9,5" memiliki strip lubang tractor feed 0,5" kiri & kanan,
// sehingga lebar area cetak bersih 8,5" = 80 kolom (10 CPI Pica).
// Margin kiri 2 kolom + lebar teks 76 kolom menyisakan 2 kolom aman di kiri & kanan.
const MARGIN_KIRI = 2;
const LEBAR_KOLOM = 76;

export const KERTAS_CONTINUOUS = {
  cf_95x11: {
    value: "cf_95x11",
    label: '9,5" × 11" Utuh (CF K2 W)',
    keterangan: "1 kuitansi per lembar utuh (66 baris @ 6 LPI)",
    barisHalaman: 66,
    ringkas: false,
  },
  cf_95x55: {
    value: "cf_95x55",
    label: '9,5" × 5,5" Bagi 2 (PRS)',
    keterangan: "Setengah lembar / 2 kuitansi per 11\" (33 baris @ 6 LPI)",
    barisHalaman: 33,
    ringkas: true,
  },
};

export const OPSI_KERTAS_ESCP = Object.values(KERTAS_CONTINUOUS);

const CMD = {
  INIT: [ESC, 0x40], // ESC @ : reset printer
  PICA: [ESC, 0x50], // ESC P : 10 CPI (80 kolom pada 8,5" cetak bersih)
  DRAFT_OFF: [ESC, 0x78, 0x00], // ESC x 0 : mode Draft (paling cepat & kuat tembus karbon 2-ply)
  BOLD_ON: [ESC, 0x45], // ESC E
  BOLD_OFF: [ESC, 0x46], // ESC F
  DOUBLE_W_ON: [ESC, 0x57, 0x01], // ESC W 1
  DOUBLE_W_OFF: [ESC, 0x57, 0x00], // ESC W 0
  LINE_SPACING_DEFAULT: [ESC, 0x32], // ESC 2 : 1/6 inci (6 LPI)
  LINE_SPACING_24DOT: [ESC, 0x33, 24], // ESC 3 24 : tepat 24 pin (24/180 inci) untuk strip logo
  SKIP_PERF_OFF: [ESC, 0x4f], // ESC O : matikan skip-over-perforation bawaan
  LEFT_MARGIN: [ESC, 0x6c, MARGIN_KIRI], // ESC l n : margin kiri aman dari lubang tractor feed
  pageLengthLines: (n) => [ESC, 0x43, Math.max(1, Math.min(127, Math.floor(n)))], // ESC C n
  CRLF: [CR, LF],
};

function ascii(teks) {
  const bersih = String(teks || "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7e]/g, " ");
  const out = [];
  for (let i = 0; i < bersih.length; i += 1) out.push(bersih.charCodeAt(i));
  return out;
}

function rataTengah(teks, lebar = LEBAR_KOLOM) {
  const s = String(teks || "")
    .trim()
    .slice(0, lebar);
  const kiri = Math.max(0, Math.floor((lebar - s.length) / 2));
  return " ".repeat(kiri) + s;
}

function kiriKanan(kiri, kanan, lebar = LEBAR_KOLOM) {
  const r = String(kanan || "").trim();
  const maksKiri = Math.max(8, lebar - r.length - 1);
  const l = String(kiri || "")
    .trim()
    .slice(0, maksKiri);
  const spasi = Math.max(1, lebar - l.length - r.length);
  return l + " ".repeat(spasi) + r;
}

function bungkusTeks(teks, lebar = LEBAR_KOLOM) {
  const kata = String(teks || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!kata.length) return [];
  const baris = [];
  let sekarang = "";
  for (const k of kata) {
    if (!sekarang) {
      sekarang = k;
    } else if (sekarang.length + 1 + k.length <= lebar) {
      sekarang += ` ${k}`;
    } else {
      baris.push(sekarang);
      sekarang = k;
    }
  }
  if (sekarang) baris.push(sekarang);
  return baris;
}

/** Ubah Uint8Array menjadi base64 (aman untuk browser & Node). */
export function bytesKeBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

/** Printer 9-pin (mis. LX-310/FX-890): perintah grafisnya berbeda dari 24-pin (LQ). */
export function printer9Pin(nama) {
  return /\b(lx|fx)[\s-]?\d{3}/i.test(String(nama || ""));
}

/**
 * Gambar RGBA → titik hitam/putih (dithering Floyd–Steinberg), supaya logo berwarna tetap
 * terlihat bentuknya dan tidak menjadi gumpalan hitam.
 */
export function rgbaKeTitik(rgba, w, h) {
  const abu = new Float32Array(w * h);
  for (let i = 0; i < abu.length; i += 1) {
    const a = rgba[i * 4 + 3] / 255;
    const lum = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    abu[i] = 255 + (lum - 255) * a; // transparan = putih kertas
  }
  const titik = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const hitam = abu[i] < 128;
      titik[i] = hitam ? 1 : 0;
      const galat = abu[i] - (hitam ? 0 : 255);
      if (x + 1 < w) abu[i + 1] += (galat * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) abu[i + w - 1] += (galat * 3) / 16;
        abu[i + w] += (galat * 5) / 16;
        if (x + 1 < w) abu[i + w + 1] += galat / 16;
      }
    }
  }
  return titik;
}

/**
 * Titik logo → perintah grafis ESC/P: 24-pin `ESC * 39` (180×180 dpi) atau 9-pin `ESC * 1`
 * (120×72 dpi). `ESC 3 24` pas satu strip untuk keduanya (24/180" dan 24/216").
 */
export function titikKeEscp(titik, w, h, { pin9 = false, offsetSpasi = 0 } = {}) {
  const tinggiStrip = pin9 ? 8 : 24;
  const out = [...CMD.LINE_SPACING_24DOT];
  for (let atas = 0; atas < h; atas += tinggiStrip) {
    out.push(...ascii(" ".repeat(offsetSpasi)));
    out.push(ESC, 0x2a, pin9 ? 1 : 39, w & 0xff, w >> 8);
    for (let x = 0; x < w; x += 1) {
      for (let y = atas; y < atas + tinggiStrip; y += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b += 1) {
          if (y + b < h && titik[(y + b) * w + x]) byte |= 0x80 >> b;
        }
        out.push(byte);
      }
    }
    out.push(...CMD.CRLF);
  }
  out.push(...CMD.LINE_SPACING_DEFAULT);
  return new Uint8Array(out);
}

/**
 * Siapkan logo untuk kuitansi dot matrix: `bytes` untuk printer dan `gambar` (PNG titik yang
 * sama) untuk pratinjau. Null bila logo gagal dimuat — kuitansi tetap bisa dicetak.
 */
export async function siapkanLogoEscp(logoUrl, { kertas, printer } = {}) {
  if (!logoUrl || typeof document === "undefined") return null;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      const batas = setTimeout(() => reject(new Error("timeout")), 2500);
      el.onload = () => {
        clearTimeout(batas);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(batas);
        reject(new Error("gagal muat logo"));
      };
      el.src = logoUrl;
    });

    // Ukuran fisik (inci): tinggi 4 strip pada lembar utuh, 3 strip pada setengah lembar.
    const pin9 = printer9Pin(printer);
    const tinggiStrip = pin9 ? 24 / 216 : 24 / 180;
    const strip = (KERTAS_CONTINUOUS[kertas]?.ringkas ? 3 : 4) + (pin9 ? 1 : 0);
    const rasio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
    const tinggiInci = Math.min(strip * tinggiStrip, 1.6 / rasio);
    const w = Math.max(8, Math.round(tinggiInci * rasio * (pin9 ? 120 : 180)));
    const h = Math.max(8, Math.round(tinggiInci * (pin9 ? 72 : 180)));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const titik = rgbaKeTitik(data.data, w, h);

    titik.forEach((t, i) => data.data.set(t ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4));
    ctx.putImageData(data, 0, 0);

    const lebarInci = tinggiInci * rasio;
    // 10 CPI: 1 kolom = 0,1 inci.
    const offsetSpasi = Math.max(0, Math.round((LEBAR_KOLOM - lebarInci * 10) / 2));
    return {
      bytes: titikKeEscp(titik, w, h, { pin9, offsetSpasi }),
      gambar: canvas.toDataURL("image/png"),
      lebarInci,
      tinggiInci,
    };
  } catch {
    return null;
  }
}

/**
 * Bangun payload byte ESC/P2 kuitansi pembayaran untuk Epson LQ-590II.
 * Cepat & tegas menembus kertas karbon rangkap, hanya menyertakan logo (tanpa QR grafis).
 */
export function buatKuitansiEscp({
  setting,
  payment,
  order,
  salinanKe,
  logoBytes = null,
  kertas = "cf_95x11",
  formFeed = true,
} = {}) {
  const spek = KERTAS_CONTINUOUS[kertas] || KERTAS_CONTINUOUS.cf_95x11;
  const out = [];
  const tambah = (...arr) => {
    for (const a of arr) {
      if (a instanceof Uint8Array) {
        for (let i = 0; i < a.length; i += 1) out.push(a[i]);
      } else if (Array.isArray(a)) {
        for (let i = 0; i < a.length; i += 1) out.push(a[i]);
      }
    }
  };
  const baris = (teks = "", { bold = false, doubleW = false } = {}) => {
    if (bold) tambah(CMD.BOLD_ON);
    if (doubleW) tambah(CMD.DOUBLE_W_ON);
    tambah(ascii(teks));
    if (doubleW) tambah(CMD.DOUBLE_W_OFF);
    if (bold) tambah(CMD.BOLD_OFF);
    tambah(CMD.CRLF);
  };
  const garis = (ch = "-") => baris(ch.repeat(LEBAR_KOLOM));

  const batal = payment?.status === "dibatalkan";
  const rincian = Array.isArray(payment?.rincian) ? payment.rincian : [];
  const tunai =
    payment?.jenis_bayar === "bayar_langsung" && payment?.metode === "tunai";
  const nonTunai =
    payment?.jenis_bayar === "bayar_langsung" &&
    ["qris", "transfer"].includes(payment?.metode);
  const salinan = labelSalinan(salinanKe);
  const kasir = namaKasirCetak(payment || {});
  const nip = String(payment?.kasir_nip || "").trim();
  const noRm = String(order?.no_rm || "").trim();
  const penjamin =
    payment?.instansi_nama ||
    (order?.penjamin ? LABEL_PENJAMIN[order.penjamin] : "") ||
    "Umum";
  const kota = String(setting?.kota_ttd || "").trim() || "Purwakarta";

  const capStatus = batal
    ? "DIBATALKAN"
    : payment?.status === "lunas"
      ? "LUNAS"
      : payment?.status === "dibebaskan"
        ? "DIBEBASKAN"
        : payment?.status === "ditagihkan"
          ? "DITAGIHKAN KE INSTANSI"
          : String(payment?.status || "").toUpperCase();

  // Inisialisasi printer 10 CPI Draft + kunci panjang halaman continuous form (ESC C n)
  // dan margin kiri aman dari strip tractor feed (ESC l 2).
  tambah(
    CMD.INIT,
    CMD.PICA,
    CMD.DRAFT_OFF,
    CMD.LINE_SPACING_DEFAULT,
    CMD.pageLengthLines(spek.barisHalaman),
    CMD.SKIP_PERF_OFF,
    CMD.LEFT_MARGIN,
  );

  // Jarak atas kecil pada kertas utuh 11" agar tidak terlalu mepet garis sobekan
  if (!spek.ringkas) baris("");

  // Logo 24-pin di atas kop (hanya bila tersedia & aktif)
  if (logoBytes?.length) {
    tambah(logoBytes);
  }

  // Kop instansi
  baris(rataTengah(setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"), {
    bold: true,
  });
  if (setting?.kop_2) baris(rataTengah(setting.kop_2), { bold: true });
  baris(rataTengah(setting?.kop_3 || "UPTD LABORATORIUM KESEHATAN"), {
    bold: true,
  });
  if (setting?.alamat) baris(rataTengah(setting.alamat));
  if (setting?.telepon) baris(rataTengah(setting.telepon));
  garis("=");

  // Judul kuitansi
  baris(rataTengah("KUITANSI PEMBAYARAN", Math.floor(LEBAR_KOLOM / 2)), {
    bold: true,
    doubleW: true,
  });
  if (batal) baris(rataTengah("*** BATAL - TIDAK BERLAKU ***"), { bold: true });
  else if (salinan) baris(rataTengah(`[ ${salinan} ]`), { bold: true });
  baris(
    kiriKanan(
      `No. Kuitansi : ${payment?.no_kwitansi || "-"}`,
      `Tanggal : ${formatTanggalWaktu(payment?.waktu_bayar)}`,
    ),
    { bold: true },
  );
  garis("-");

  // Identitas pasien & kunjungan
  baris(
    kiriKanan(
      `Telah terima : ${payment?.nama_pasien || "-"}`,
      noRm ? `No. RM : ${noRm}` : "",
    ),
  );
  baris(
    kiriKanan(
      `No. Lab      : ${payment?.no_lab || "-"}`,
      `Penjamin : ${penjamin}`,
    ),
  );
  garis("-");

  // Tabel rincian pemeriksaan
  baris(kiriKanan("No  Pemeriksaan", "Tarif (Rp)"), { bold: true });
  garis("-");
  rincian.forEach((r, idx) => {
    const no = String(idx + 1).padStart(2, " ");
    const harga = rupiah(r.tarif);
    baris(kiriKanan(`${no}. ${r.nama || r.kode || "-"}`, harga));
  });
  garis("-");

  // Total & rincian pembayaran
  baris(kiriKanan("TOTAL BAYAR", `Rp ${rupiah(payment?.total)}`), {
    bold: true,
  });
  if (tunai) {
    baris(
      kiriKanan("Diterima (Tunai)", `Rp ${rupiah(payment?.jumlah_diterima)}`),
    );
    baris(kiriKanan("Kembalian", `Rp ${rupiah(payment?.kembalian)}`));
  } else if (nonTunai) {
    baris(
      kiriKanan(
        `Metode : ${labelMetode(payment?.metode)}`,
        `Ref : ${payment?.no_referensi || "belum dicatat"}`,
      ),
    );
  } else {
    baris(`Jenis  : ${labelJenis(payment?.jenis_bayar)}`);
  }
  const catatan = [];
  if (payment?.jenis_bayar === "dibebaskan") {
    catatan.push(
      `Alasan : ${payment.alasan_pembebasan_nama || "-"}${
        payment.keterangan_bebas ? `, ${payment.keterangan_bebas}` : ""
      }${payment.pemberi_persetujuan ? ` (disetujui ${payment.pemberi_persetujuan})` : ""}`,
    );
  }
  if (payment?.jenis_bayar === "tagihan_instansi") {
    catatan.push(
      `Ditagihkan ke ${payment.instansi_nama || "-"}${
        payment.instansi_no_pks ? `, PKS ${payment.instansi_no_pks}` : ""
      }`,
    );
  }
  if (batal) {
    catatan.push(
      `Dibatalkan : ${payment.batal_alasan || "-"}${
        payment.refund ? `, refund Rp ${rupiah(payment.refund)}` : ""
      }`,
    );
  }
  for (const c of catatan) for (const b of bungkusTeks(c)) baris(b);

  for (const b of bungkusTeks(
    `Terbilang : ${terbilangKapital(payment?.total || 0)}`,
  )) {
    baris(b);
  }
  baris(kiriKanan(`Status : ${capStatus}`, ""), { bold: true });
  garis("-");

  if (setting?.dasar_tarif) {
    for (const b of bungkusTeks(setting.dasar_tarif)) baris(b);
  }

  // Area tanda tangan kasir di sisi kanan
  if (!spek.ringkas) baris("");
  baris(kiriKanan("", `${kota}, ${formatTanggal(payment?.waktu_bayar)}`));
  baris(kiriKanan("", "Petugas Kasir,"));
  baris("");
  if (!spek.ringkas) baris("");
  baris(kiriKanan("", `( ${kasir || ".................."} )`), { bold: true });
  if (nip) baris(kiriKanan("", `NIP. ${nip}`));

  // Gulung kertas: Form Feed tepat ke perforasi (11" / 5,5"), atau 6 baris kosong untuk sobek manual.
  if (formFeed) {
    tambah([FF]);
  } else {
    for (let i = 0; i < 6; i += 1) tambah(CMD.CRLF);
  }

  return new Uint8Array(out);
}

/** Isi teks dari byte ESC/P2 (perintah printer dibuang) — untuk pratinjau di layar, tanpa logo. */
export function escpKeTeks(bytes) {
  const berparameter = new Set([0x78, 0x57, 0x33, 0x6c, 0x43]); // x W 3 l C : 1 parameter
  let teks = "";
  let lebarGanda = false;
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b === ESC) {
      if (bytes[i + 1] === 0x57) lebarGanda = bytes[i + 2] === 1;
      i += berparameter.has(bytes[i + 1]) ? 2 : 1;
    } else if (b === LF) {
      teks += "\n";
    } else if (b >= 0x20) {
      teks += String.fromCharCode(b) + (lebarGanda ? " " : "");
    }
  }
  return teks.trimEnd();
}
