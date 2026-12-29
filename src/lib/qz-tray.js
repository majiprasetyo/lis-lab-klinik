// Klien QZ Tray (peramban) + pemetaan printer per komputer (localStorage).
// Menggunakan penandatanganan digital RSA-SHA512 dari server agar QZ Tray bekerja tanpa popup.
import { qzCertFn, qzSignFn } from "@/lib/server-fns";
import { bytesKeBase64 } from "@/lib/qz-escp";

const KUNCI_PRINTER = "lis.printer.qz.v1";

export const PENGATURAN_PRINTER_BAWAAN = {
  aktif: false,
  printer: {
    kuitansi: "",
    label: "",
    dokumen: "",
    antrean: "",
  },
  // Kuitansi: "escp" = dot matrix cepat ESC/P2 + logo (LQ-590II), "pdf" = tampilan A5/Struk biasa.
  modeKuitansi: "escp",
  kuitansiKertas: "cf_95x11",
  kuitansiLogo: true,
  kuitansiFormFeed: true,
  // Label: "zpl" = RAW ZPL II 203 dpi (Zebra ZD230), "pdf" = grafis standar.
  modeLabel: "zpl",
};

/** Baca pemetaan printer QZ Tray yang tersimpan khusus di komputer ini. */
export function bacaPengaturanPrinter() {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(KUNCI_PRINTER) || "{}",
    );
    return {
      aktif: Boolean(raw.aktif),
      printer: {
        kuitansi: String(raw?.printer?.kuitansi || ""),
        label: String(raw?.printer?.label || ""),
        dokumen: String(raw?.printer?.dokumen || ""),
        antrean: String(raw?.printer?.antrean || ""),
      },
      modeKuitansi: raw.modeKuitansi === "pdf" ? "pdf" : "escp",
      kuitansiKertas: raw.kuitansiKertas === "cf_95x55" ? "cf_95x55" : "cf_95x11",
      kuitansiLogo: raw.kuitansiLogo !== false,
      kuitansiFormFeed: raw.kuitansiFormFeed !== false,
      modeLabel: raw.modeLabel === "pdf" ? "pdf" : "zpl",
    };
  } catch {
    return {
      ...PENGATURAN_PRINTER_BAWAAN,
      printer: { ...PENGATURAN_PRINTER_BAWAAN.printer },
    };
  }
}

export function simpanPengaturanPrinter(p) {
  try {
    globalThis.localStorage?.setItem(KUNCI_PRINTER, JSON.stringify(p));
  } catch {
    /* localStorage tidak tersedia */
  }
}

/** Nama printer QZ Tray untuk jenis dokumen tertentu (kosong bila QZ Tray nonaktif/belum dipetakan). */
export function printerQzUntuk(jenis = "dokumen") {
  const p = bacaPengaturanPrinter();
  if (!p.aktif) return "";
  return String(p.printer?.[jenis] || "").trim();
}

/** Kuitansi di komputer ini dikirim RAW ESC/P2 ke dot matrix (cepat), bukan lewat dialog/PDF. */
export function kuitansiRawAktif() {
  return Boolean(printerQzUntuk("kuitansi")) && bacaPengaturanPrinter().modeKuitansi === "escp";
}

/** Nama printer dot matrix di daftar printer Windows (kosong bila tidak ada yang cocok). */
export function tebakPrinterDotMatrix(daftar = []) {
  // Bukan sekadar "ESC/P": driver inkjet Epson bernama "ESC/P-R".
  return (
    daftar.find((p) => /\b(lq|lx|fx|plq)[\s-]?\d{3}/i.test(p)) ||
    daftar.find((p) => /dot[\s-]?matrix|esc\/?p\s?2/i.test(p)) ||
    ""
  );
}

/** Pasang printer dot matrix untuk kuitansi RAW di komputer ini. */
export function aktifkanKuitansiRaw(namaPrinter) {
  const p = bacaPengaturanPrinter();
  // Logo memakai grafis 24-pin; printer 9-pin (LX/FX) mencetaknya sebagai karakter acak.
  const sembilanPin = /\b(lx|fx)[\s-]?\d{3}/i.test(namaPrinter);
  simpanPengaturanPrinter({
    ...p,
    aktif: true,
    modeKuitansi: "escp",
    kuitansiLogo: sembilanPin ? false : p.kuitansiLogo,
    printer: { ...p.printer, kuitansi: namaPrinter },
  });
}

let qzMod = null;
let securityTerpasang = false;
let certCache = null;

async function muatQz() {
  if (typeof window === "undefined")
    throw new Error("QZ Tray hanya berjalan di peramban.");
  if (!qzMod) {
    const m = await import("qz-tray");
    qzMod = m.default || m;
  }
  if (!securityTerpasang) {
    qzMod.security.setCertificatePromise((resolve, reject) => {
      if (certCache) {
        resolve(certCache);
        return;
      }
      qzCertFn()
        .then((res) => {
          certCache = res?.cert_pem || "";
          if (!certCache)
            throw new Error("Sertifikat QZ Tray tidak tersedia di server.");
          resolve(certCache);
        })
        .catch(reject);
    });

    qzMod.security.setSignatureAlgorithm("SHA512");
    qzMod.security.setSignaturePromise((toSign) => (resolve, reject) => {
      qzSignFn({ data: { toSign: String(toSign || "") } })
        .then((res) => {
          if (!res?.signature) throw new Error("Tanda tangan QZ Tray kosong.");
          resolve(res.signature);
        })
        .catch(reject);
    });
    securityTerpasang = true;
  }
  return qzMod;
}

/** Bersihkan cache sertifikat lokal bila admin baru saja membuat ulang sertifikat di server. */
export function resetCacheSertifikatQz() {
  certCache = null;
}

/** Hubungkan ke aplikasi desktop QZ Tray lokal (timeout 5 detik agar tidak menggantung). */
export async function pastikanTerhubungQz() {
  const qz = await muatQz();
  if (qz.websocket.isActive()) return qz;
  await Promise.race([
    qz.websocket.connect({ retries: 2, delay: 1 }),
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              "QZ Tray tidak merespons. Pastikan aplikasi QZ Tray aktif di komputer ini.",
            ),
          ),
        5000,
      ),
    ),
  ]);
  return qz;
}

/** Cek status koneksi & ambil versi QZ Tray + daftar printer Windows/OS. */
export async function statusDanPrinterQz() {
  const qz = await pastikanTerhubungQz();
  const [versi, daftar] = await Promise.all([
    qz.api.getVersion().catch(() => ""),
    qz.printers.find().catch(() => []),
  ]);
  const printers = Array.isArray(daftar) ? daftar : daftar ? [daftar] : [];
  return { terhubung: true, versi, printers };
}

/** Kirim perintah RAW teks (ZPL Zebra ZD230) langsung ke printer target. */
export async function cetakRawTeksQz(namaPrinter, teksRaw) {
  const qz = await pastikanTerhubungQz();
  const cfg = qz.configs.create(namaPrinter);
  await qz.print(cfg, [String(teksRaw || "")]);
}

/** Kirim perintah RAW biner (ESC/P2 Epson LQ-590II dengan logo) dalam format base64. */
export async function cetakRawBytesQz(namaPrinter, bytes) {
  const qz = await pastikanTerhubungQz();
  const cfg = qz.configs.create(namaPrinter);
  await qz.print(cfg, [
    {
      type: "raw",
      format: "command",
      flavor: "base64",
      data: bytesKeBase64(bytes),
    },
  ]);
}

/** Urai string ukuran kertas ("A4", "A5", "50mm 25mm", "80mm 200mm") ke mm { width, height }. */
function ukuranMm(page) {
  const s = String(page || "A4")
    .trim()
    .toLowerCase();
  if (s === "a4") return { width: 210, height: 297, margin: 10 };
  if (s === "a5") return { width: 148, height: 210, margin: 6 };
  const m = /(\d+(?:\.\d+)?)\s*mm\s+(\d+(?:\.\d+)?)\s*mm/.exec(s);
  if (m) return { width: Number(m[1]), height: Number(m[2]), margin: 0 };
  return { width: 210, height: 297, margin: 10 };
}

/**
 * Render elemen DOM yang sudah terpasang di halaman menjadi PDF tajam (html2canvas + jsPDF)
 * lalu kirim silent langsung ke printer A4/A5 (mis. Epson L3210) melalui QZ Tray.
 */
export async function cetakElemenPdfQz(
  namaPrinter,
  elemen,
  { page = "A4" } = {},
) {
  const qz = await pastikanTerhubungQz();
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const { width, height, margin } = ukuranMm(page);
  const canvas = await html2canvas(elemen, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
  });

  const imgData = canvas.toDataURL("image/png");
  const orientasi = width > height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation: orientasi,
    unit: "mm",
    format: [width, height],
    compress: true,
  });

  const lebarCetak = width - margin * 2;
  const tinggiCetakHalaman = height - margin * 2;
  const tinggiTotalMm =
    (canvas.height * lebarCetak) / Math.max(1, canvas.width);

  let sisaTinggi = tinggiTotalMm;
  let offsetY = margin;
  pdf.addImage(
    imgData,
    "PNG",
    margin,
    offsetY,
    lebarCetak,
    tinggiTotalMm,
    undefined,
    "FAST",
  );
  sisaTinggi -= tinggiCetakHalaman;

  // Multi-halaman otomatis bila dokumen A4 lebih panjang dari 1 halaman.
  while (sisaTinggi > 2) {
    pdf.addPage([width, height], orientasi);
    offsetY -= tinggiCetakHalaman;
    pdf.addImage(
      imgData,
      "PNG",
      margin,
      offsetY,
      lebarCetak,
      tinggiTotalMm,
      undefined,
      "FAST",
    );
    sisaTinggi -= tinggiCetakHalaman;
  }

  const dataUri = pdf.output("datauristring");
  const base64 = dataUri.split(",")[1] || "";
  if (!base64) throw new Error("Gagal membuat PDF untuk QZ Tray.");

  const cfg = qz.configs.create(namaPrinter, {
    size: { width, height },
    units: "mm",
    scaleContent: true,
    rasterize: false,
  });
  await qz.print(cfg, [
    {
      type: "pixel",
      format: "pdf",
      flavor: "base64",
      data: base64,
    },
  ]);
}

/**
 * Buat skrip installer Windows (.bat) sekali klik agar QZ Tray di PC loket mempercayai
 * sertifikat self-signed LIS secara permanen (0 popup selamanya).
 */
export function buatSkripInstallerWindows(certPem) {
  const barisCert = String(certPem || "")
    .replace(/\r/g, "")
    .trim()
    .split("\n")
    .filter(Boolean);

  const echoCert = barisCert.map((l) => `  echo ${l}`).join("\r\n");

  return [
    "@echo off",
    "setlocal enabledelayedexpansion",
    "title Pasang Sertifikat QZ Tray - LIS Labkes Purwakarta",
    "",
    "net session >nul 2>&1",
    "if %errorlevel% neq 0 (",
    "  echo.",
    "  echo [PERLU AKSES ADMINISTRATOR]",
    "  echo Klik kanan file ini lalu pilih 'Run as administrator'.",
    "  echo.",
    "  pause",
    "  exit /b 1",
    ")",
    "",
    'set "QZDIR="',
    'if exist "%ProgramFiles%\\QZ Tray\\qz-tray.jar" set "QZDIR=%ProgramFiles%\\QZ Tray"',
    'if exist "%ProgramFiles(x86)%\\QZ Tray\\qz-tray.jar" set "QZDIR=%ProgramFiles(x86)%\\QZ Tray"',
    'if exist "%LocalAppData%\\Programs\\QZ Tray\\qz-tray.jar" set "QZDIR=%LocalAppData%\\Programs\\QZ Tray"',
    'if "%QZDIR%"=="" if exist "%ProgramFiles%\\QZ Tray\\qz-tray.properties" set "QZDIR=%ProgramFiles%\\QZ Tray"',
    'if "%QZDIR%"=="" if exist "%ProgramFiles(x86)%\\QZ Tray\\qz-tray.properties" set "QZDIR=%ProgramFiles(x86)%\\QZ Tray"',
    "",
    'if "%QZDIR%"=="" (',
    "  echo [GAGAL] Folder QZ Tray tidak ditemukan.",
    "  echo Pastikan QZ Tray sudah diinstall terlebih dahulu dari https://qz.io/download/",
    "  pause",
    "  exit /b 1",
    ")",
    "",
    "echo Menemukan QZ Tray di: %QZDIR%",
    'set "CERTFILE=%QZDIR%\\override.crt"',
    'set "PROPFILE=%QZDIR%\\qz-tray.properties"',
    "",
    "echo Menulis sertifikat LIS Labkes Purwakarta...",
    "(",
    echoCert,
    ') > "%CERTFILE%"',
    "",
    'if not exist "%CERTFILE%" (',
    "  echo [GAGAL] Tidak bisa menulis %CERTFILE%.",
    "  pause",
    "  exit /b 1",
    ")",
    "",
    'if exist "%PROPFILE%" (',
    '  findstr /v /i /b "authcert.override=" "%PROPFILE%" > "%PROPFILE%.tmp"',
    '  echo.>> "%PROPFILE%.tmp"',
    '  echo authcert.override=override.crt>> "%PROPFILE%.tmp"',
    '  move /y "%PROPFILE%.tmp" "%PROPFILE%" >nul',
    ") else (",
    '  echo authcert.override=override.crt> "%PROPFILE%"',
    ")",
    "",
    "echo Menghentikan proses QZ Tray yang sedang berjalan...",
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*qz-tray*\' -or $_.Name -ieq \'qz-tray.exe\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1',
    "taskkill /IM qz-tray.exe /F >nul 2>&1",
    "timeout /t 2 /nobreak >nul",
    "",
    'sc query "qz-tray" >nul 2>&1',
    "if %errorlevel% equ 0 (",
    "  echo Memulai ulang layanan Windows qz-tray...",
    '  net stop "qz-tray" >nul 2>&1',
    '  net start "qz-tray" >nul 2>&1',
    ") else (",
    "  echo Menjalankan ulang QZ Tray...",
    '  if exist "%QZDIR%\\qz-tray.exe" start "" "%QZDIR%\\qz-tray.exe"',
    ")",
    "",
    "echo.",
    "echo ============================================================",
    "echo BERHASIL! Sertifikat LIS Labkes Purwakarta sudah terpasang.",
    "echo.",
    "echo Langkah terakhir (1 kali saja di PC ini):",
    "echo  1. Segarkan halaman Pengaturan Printer (F5) di browser.",
    "echo  2. Pada popup QZ Tray (perisai HIJAU), centang:",
    "echo     [v] Remember this decision  lalu klik  Allow.",
    "echo  3. Setelah itu cetak berjalan langsung TANPA POPUP selamanya.",
    "echo ============================================================",
    "echo.",
    "pause",
    "",
  ].join("\r\n");
}
