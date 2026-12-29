// Pembentuk perintah RAW ESC/P2 untuk printer dot matrix 24-pin Epson LQ-590II.
// Dirancang agar cetak kuitansi cepat & menembus kertas karbon rangkap, dengan logo lab
// di bagian atas (tanpa QR grafis yang memperlambat dot matrix).
import { formatTanggal, formatTanggalWaktu, rupiah } from "@/lib/format";
import {
  labelJenis,
  labelMetode,
  labelSalinan,
  namaKasirCetak,
  terbilang,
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

/**
 * Konversi data gambar monokrom (RGBA array dari Canvas) menjadi perintah grafis 24-pin ESC/P2
 * (`ESC * 39 nL nH`, 180×180 dpi) agar logo tercetak rapi & cepat di Epson LQ-590II.
 * Dipisahkan sebagai fungsi murni supaya bisa diuji tanpa DOM.
 */
export function rgbaKeEscp24Pin(
  rgba,
  width,
  height,
  { ambang = 175, offsetSpasi = 32 } = {},
) {
  const out = [];
  const w = Math.max(1, Math.min(360, Math.floor(width)));
  const h = Math.max(1, Math.min(144, Math.floor(height)));
  const nL = w & 0xff;
  const nH = (w >> 8) & 0xff;
  const indent = ascii(" ".repeat(Math.max(0, offsetSpasi)));

  out.push(...CMD.LINE_SPACING_24DOT);

  for (let bandY = 0; bandY < h; bandY += 24) {
    out.push(...indent);
    // ESC * 39 nL nH : 24-dot triple density (180 dpi)
    out.push(ESC, 0x2a, 39, nL, nH);
    for (let x = 0; x < w; x += 1) {
      for (let k = 0; k < 3; k += 1) {
        let byte = 0;
        for (let b = 0; b < 8; b += 1) {
          const y = bandY + k * 8 + b;
          if (y < h) {
            const idx = (y * width + x) * 4;
            const a = rgba[idx + 3] ?? 255;
            // Piksel transparan dianggap putih (kertas); gelap di bawah ambang = cetak titik.
            if (a > 80) {
              const lum =
                0.299 * rgba[idx] +
                0.587 * rgba[idx + 1] +
                0.114 * rgba[idx + 2];
              if (lum < ambang) byte |= 1 << (7 - b);
            }
          }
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
 * Muat URL logo di peramban → skalakan ke tinggi 48–72 px (2–3 strip 24-pin) → byte ESC/P2.
 * Jika logo gagal dimuat (CORS/kosong), mengembalikan null tanpa menggagalkan cetak kuitansi.
 */
export async function logoUrlKeEscp(
  logoUrl,
  { tinggiMaks = 72, lebarMaks = 96 } = {},
) {
  if (
    !logoUrl ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  )
    return null;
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

    const rasio = Math.min(
      lebarMaks / (img.naturalWidth || 1),
      tinggiMaks / (img.naturalHeight || 1),
      1,
    );
    const w = Math.max(16, Math.round((img.naturalWidth || 48) * rasio));
    const h = Math.max(16, Math.round((img.naturalHeight || 48) * rasio));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // Posisikan logo di tengah 78 kolom (1 kolom 10 CPI = 18 dot pada 180 dpi).
    const lebarKolomLogo = Math.ceil(w / 18);
    const offsetSpasi = Math.max(
      0,
      Math.floor((LEBAR_KOLOM - lebarKolomLogo) / 2),
    );
    return rgbaKeEscp24Pin(data, w, h, { offsetSpasi });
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
    `Terbilang : ${terbilang(payment?.total || 0)}`,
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
