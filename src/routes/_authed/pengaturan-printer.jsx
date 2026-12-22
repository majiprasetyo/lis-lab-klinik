import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  WifiOff,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { PrintArea } from "@/components/common/PrintArea";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { base44 } from "@/api/base44Client";
import { satuRecord } from "@/lib/lab-api";
import { qzBuatUlangSertifikatFn, qzCertFn } from "@/lib/server-fns";
import {
  bacaPengaturanPrinter,
  buatSkripInstallerWindows,
  cetakRawBytesQz,
  cetakRawTeksQz,
  resetCacheSertifikatQz,
  simpanPengaturanPrinter,
  statusDanPrinterQz,
} from "@/lib/qz-tray";
import {
  buatKuitansiEscp,
  logoUrlKeEscp,
  OPSI_KERTAS_ESCP,
} from "@/lib/qz-escp";
import { buatLabelZpl } from "@/lib/qz-zpl";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/pengaturan-printer")({
  component: PengaturanPrinterPage,
  head: () => ({
    meta: [{ title: "Pengaturan Printer (QZ Tray) · LIS Labkes Purwakarta" }],
  }),
});

function unduhTeks(namaFile, isi, tipe = "text/plain;charset=utf-8") {
  const blob = new Blob([isi], { type: tipe });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Cocokkan otomatis nama printer Windows ke jenis cetakan (LQ-590II, ZD230, L3210). */
function tebakPrinter(daftar = []) {
  const cari = (rx) => daftar.find((p) => rx.test(p)) || "";
  return {
    kuitansi: cari(
      /lq[\s-]?590|lq[\s-]?310|lx[\s-]?310|dot[\s-]?matrix|esc\/?p/i,
    ),
    label: cari(/zd[\s-]?230|zebra|zdesigner|xprinter|argox|tsc|barcode/i),
    dokumen: cari(
      /l3210|l3110|l3250|laserjet|inkjet|canon|brother|epson\s+l\d/i,
    ),
    antrean: cari(/pos[\s-]?80|pos[\s-]?58|thermal|tm[\s-]?t82/i),
  };
}

function PilihPrinterField({
  label,
  hint,
  value,
  daftar,
  onChange,
  icon: Icon,
}) {
  const adaDiDaftar = !value || daftar.includes(value);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        {Icon ? <Icon className="h-4 w-4 text-sky-600" /> : null}
        <label className="text-[13px] font-bold text-slate-900">{label}</label>
      </div>
      {hint ? <p className="text-[11.5px] text-slate-500">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        <select
          value={adaDiDaftar ? value : "__custom"}
          onChange={(e) => {
            if (e.target.value !== "__custom") onChange(e.target.value);
          }}
          className="h-9 min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-medium text-slate-900 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
        >
          <option value="">— Pakai dialog cetak browser (bawaan) —</option>
          {daftar.map((nama) => (
            <option key={nama} value={nama}>
              {nama}
            </option>
          ))}
          {!adaDiDaftar ? (
            <option value="__custom">{value} (tersimpan)</option>
          ) : null}
        </select>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Atau ketik nama printer persis…"
          className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
        />
      </div>
    </div>
  );
}

function PengaturanPrinterPage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const muatCertFn = useServerFn(qzCertFn);
  const regenCertFn = useServerFn(qzBuatUlangSertifikatFn);

  const [cfg, setCfg] = useState(() => bacaPengaturanPrinter());
  const [cert, setCert] = useState(null);
  const [certLoading, setCertLoading] = useState(true);
  const [regenBusy, setRegenBusy] = useState(false);

  const [qzState, setQzState] = useState({
    cek: false,
    terhubung: false,
    versi: "",
    printers: [],
    error: "",
  });

  const [settingLab, setSettingLab] = useState(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [tesBusy, setTesBusy] = useState("");
  const [tesA4, setTesA4] = useState(false);

  useEffect(() => {
    setCfg(bacaPengaturanPrinter());
  }, []);

  useEffect(() => {
    let alive = true;
    muatCertFn()
      .then((res) => {
        if (alive) setCert(res);
      })
      .catch(() => {
        if (alive) setCert(null);
      })
      .finally(() => {
        if (alive) setCertLoading(false);
      });

    satuRecord("Setting", { kunci: "default" })
      .then(async (s) => {
        if (!alive) return;
        setSettingLab(s);
        if (s?.logo) {
          const r = await base44.integrations.Core.CreateFileSignedUrl({
            file_uri: s.logo,
          }).catch(() => null);
          if (alive && r?.signed_url) setLogoUrl(r.signed_url);
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [muatCertFn]);

  function perbarui(patch) {
    setCfg((prev) => {
      const next =
        typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      simpanPengaturanPrinter(next);
      return next;
    });
  }

  function ubahPrinter(jenis, nama) {
    perbarui((prev) => ({
      ...prev,
      printer: { ...prev.printer, [jenis]: nama },
    }));
  }

  const hubungkanQz = useCallback(async ({ senyap = false } = {}) => {
    setQzState((s) => ({ ...s, cek: true, error: "" }));
    try {
      const res = await statusDanPrinterQz();
      setQzState({
        cek: false,
        terhubung: true,
        versi: res.versi,
        printers: res.printers,
        error: "",
      });
      if (!senyap) {
        toast.success(
          `QZ Tray v${res.versi || "2"} terhubung (${res.printers.length} printer ditemukan)`,
        );
      }
    } catch (err) {
      const msg = err?.message || "QZ Tray tidak terhubung.";
      setQzState((s) => ({ ...s, cek: false, terhubung: false, error: msg }));
      if (!senyap) toast.error(msg);
    }
  }, []);

  useEffect(() => {
    hubungkanQz({ senyap: true });
  }, [hubungkanQz]);

  function terapkanTebakan() {
    if (!qzState.printers.length) {
      toast.error(
        "Hubungkan QZ Tray terlebih dahulu agar daftar printer terbaca.",
      );
      return;
    }
    const hasil = tebakPrinter(qzState.printers);
    const ketemu = Object.values(hasil).filter(Boolean).length;
    if (!ketemu) {
      toast.warning(
        "Tidak ada nama printer LQ-590II / ZD230 / L3210 yang cocok otomatis — silakan pilih manual.",
      );
      return;
    }
    perbarui((prev) => ({
      ...prev,
      aktif: true,
      printer: {
        kuitansi: hasil.kuitansi || prev.printer.kuitansi,
        label: hasil.label || prev.printer.label,
        dokumen: hasil.dokumen || prev.printer.dokumen,
        antrean: hasil.antrean || prev.printer.antrean,
      },
    }));
    toast.success(`${ketemu} printer berhasil dipetakan otomatis.`);
  }

  async function tesKuitansi() {
    const nama = cfg.printer.kuitansi.trim();
    if (!nama) {
      toast.error(
        "Pilih printer Kuitansi (mis. Epson LQ-590II) terlebih dahulu.",
      );
      return;
    }
    setTesBusy("kuitansi");
    try {
      const logoBytes =
        cfg.kuitansiLogo && logoUrl
          ? await logoUrlKeEscp(logoUrl, {
              tinggiMaks: cfg.kuitansiKertas === "cf_95x55" ? 48 : 72,
            })
          : null;
      const bytes = buatKuitansiEscp({
        setting: settingLab,
        order: { no_rm: "RM-000001", penjamin: "umum" },
        payment: {
          no_kwitansi: "KW/UJI/0001",
          no_lab: "LK-UJI-0001",
          nama_pasien: "CONTOH PASIEN UJI",
          waktu_bayar: new Date().toISOString(),
          status: "lunas",
          jenis_bayar: "bayar_langsung",
          metode: "tunai",
          total: 45000,
          jumlah_diterima: 50000,
          kembalian: 5000,
          kasir_nama: user?.full_name || "Petugas Kasir",
          rincian: [
            { kode: "DL", nama: "Darah Lengkap (Uji Cetak)", tarif: 30000 },
            {
              kode: "GDS",
              nama: "Glukosa Darah Sewaktu (Uji Cetak)",
              tarif: 15000,
            },
          ],
        },
        salinanKe: 1,
        logoBytes,
        kertas: cfg.kuitansiKertas,
        formFeed: cfg.kuitansiFormFeed,
      });
      await cetakRawBytesQz(nama, bytes);
      toast.success(`Kuitansi uji ESC/P2 dikirim ke ${nama}`);
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim tes cetak kuitansi.");
    } finally {
      setTesBusy("");
    }
  }

  async function tesLabel() {
    const nama = cfg.printer.label.trim();
    if (!nama) {
      toast.error(
        "Pilih printer Label Barcode (mis. Zebra ZD230) terlebih dahulu.",
      );
      return;
    }
    setTesBusy("label");
    try {
      const zpl = buatLabelZpl({
        order: {
          no_lab: "LK-261221-0001",
          nama_pasien: "CONTOH PASIEN UJI",
          no_rm: "RM-000001",
          jenis_kelamin: "L",
          tgl_lahir: "1990-05-12",
          tgl_permintaan: new Date().toISOString(),
          prioritas: "rutin",
        },
        specimens: [
          {
            barcode: "LK-261221-0001-DAR",
            jenis_spesimen: "Darah EDTA",
            created_date: new Date().toISOString(),
          },
        ],
        catatan: "TES CETAK ZPL ZEBRA ZD230",
      });
      await cetakRawTeksQz(nama, zpl);
      toast.success(`Label uji ZPL dikirim ke ${nama}`);
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim tes cetak label.");
    } finally {
      setTesBusy("");
    }
  }

  function unduhInstallerBat() {
    if (!cert?.cert_pem) {
      toast.error("Sertifikat belum dimuat.");
      return;
    }
    unduhTeks(
      "pasang-sertifikat-qz-labkes.bat",
      buatSkripInstallerWindows(cert.cert_pem),
      "application/bat;charset=utf-8",
    );
    toast.success(
      "File installer diunduh — klik kanan lalu pilih 'Run as administrator' di PC loket.",
    );
  }

  function unduhCertPem() {
    if (!cert?.cert_pem) return;
    unduhTeks("override.crt", cert.cert_pem, "application/x-x509-ca-cert");
  }

  async function buatUlangCert() {
    if (
      !window.confirm(
        "Buat ulang sertifikat QZ Tray baru? Jika dilanjutkan, semua PC loket perlu menjalankan ulang file installer (.bat) agar tidak muncul popup.",
      )
    ) {
      return;
    }
    setRegenBusy(true);
    try {
      const res = await regenCertFn();
      resetCacheSertifikatQz();
      setCert(res);
      toast.success("Sertifikat QZ Tray baru berhasil dibuat.");
    } catch (err) {
      toast.error(err?.message || "Gagal membuat ulang sertifikat.");
    } finally {
      setRegenBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pengaturan Printer (QZ Tray)"
        description="Arahkan tiap jenis cetakan langsung ke printer berbeda di komputer ini (Epson LQ-590II, Zebra ZD230, Epson L3210) tanpa dialog cetak & tanpa popup."
      />

      {/* Kartu 1: Status koneksi & aktifkan per komputer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                qzState.terhubung
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-500",
              )}
            >
              {qzState.terhubung ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <WifiOff className="h-5 w-5" />
              )}
            </span>
            <div>
              <p className="text-[13.5px] font-bold text-slate-900">
                {qzState.terhubung
                  ? `QZ Tray terhubung${qzState.versi ? ` (v${qzState.versi})` : ""}`
                  : "QZ Tray belum terhubung di komputer ini"}
              </p>
              <p className="text-[12px] text-slate-500">
                {qzState.terhubung
                  ? `${qzState.printers.length} printer Windows terdeteksi. Pemetaan disimpan khusus di komputer ini.`
                  : qzState.error ||
                    "Pastikan aplikasi QZ Tray sudah berjalan di pojok kanan bawah (system tray) Windows."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 rounded-xl text-[12.5px]"
              disabled={qzState.cek}
              onClick={() => hubungkanQz()}
            >
              {qzState.cek ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Hubungkan &amp; muat printer
            </Button>
            {qzState.printers.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 rounded-xl border-sky-200 bg-sky-50 text-[12.5px] font-semibold text-sky-800 hover:bg-sky-100"
                onClick={terapkanTebakan}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Deteksi otomatis
              </Button>
            ) : null}
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div>
            <p className="text-[13px] font-bold text-slate-900">
              Aktifkan cetak langsung QZ Tray di komputer ini
            </p>
            <p className="text-[11.5px] text-slate-500">
              Jika dimatikan atau QZ Tray sedang tidak aktif, cetakan otomatis
              kembali memakai dialog cetak browser biasa sehingga pelayanan
              tetap lancar.
            </p>
          </div>
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-sky-600"
            checked={cfg.aktif}
            onChange={(e) => {
              perbarui({ aktif: e.target.checked });
              toast.success(
                e.target.checked
                  ? "Cetak langsung QZ Tray diaktifkan di komputer ini."
                  : "Cetak langsung QZ Tray dinonaktifkan (kembali ke dialog browser).",
              );
            }}
          />
        </label>
      </section>

      {/* Kartu 2: Pemetaan 3+ printer per jenis dokumen */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4">
          <h2 className="text-[14px] font-extrabold text-slate-900">
            Pemetaan Printer per Jenis Cetakan
          </h2>
          <p className="text-[12px] text-slate-500">
            Kosongkan pilihan jika ingin jenis cetakan tertentu tetap memakai
            dialog browser.
          </p>
        </div>

        <div className="space-y-5">
          {/* 1. Kuitansi -> Epson LQ-590II */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
            <PilihPrinterField
              icon={Printer}
              label="1. Kuitansi Pembayaran (Kasir)"
              hint="Disarankan: Epson LQ-590II (Dot Matrix 24-pin)"
              value={cfg.printer.kuitansi}
              daftar={qzState.printers}
              onChange={(v) => ubahPrinter("kuitansi", v)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                {[
                  { value: "escp", label: "Dot Matrix Cepat ESC/P2 + Logo" },
                  { value: "pdf", label: "Tampilan A5 / Struk (PDF)" },
                ].map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => perbarui({ modeKuitansi: m.value })}
                    className={cn(
                      "px-3 py-1.5 text-[12px] font-semibold transition-colors",
                      cfg.modeKuitansi === m.value
                        ? "bg-sky-700 text-white"
                        : "text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {cfg.modeKuitansi === "escp" ? (
                <div className="w-full space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-semibold text-slate-700">
                      Ukuran Continuous Form:
                    </span>
                    <div className="inline-flex flex-wrap overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {OPSI_KERTAS_ESCP.map((k) => (
                        <button
                          key={k.value}
                          type="button"
                          onClick={() => perbarui({ kuitansiKertas: k.value })}
                          title={k.keterangan}
                          className={cn(
                            "px-3 py-1.5 text-[12px] font-semibold transition-colors",
                            cfg.kuitansiKertas === k.value
                              ? "bg-sky-700 text-white"
                              : "text-slate-600 hover:bg-slate-50",
                          )}
                        >
                          {k.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11.5px] text-slate-500">
                    {cfg.kuitansiKertas === "cf_95x55"
                      ? 'Mengirim panjang halaman 5,5" (33 baris @ 6 LPI, margin kiri-kanan 2 kolom) agar berhenti tepat di perforasi tengah (kertas bagi 2 / PRS).'
                      : 'Pas untuk Paperline CF K2 W 9,5" × 11" (2 Ply NCR Putih/Merah): 10 CPI Draft, 76 kolom + margin aman 2 kolom, panjang halaman dikunci 11" (66 baris) agar Form Feed berhenti persis di garis sobekan.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[12px] text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-sky-600"
                        checked={cfg.kuitansiLogo}
                        onChange={(e) =>
                          perbarui({ kuitansiLogo: e.target.checked })
                        }
                      />
                      Cetak logo di atas kop (tanpa QR)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-sky-600"
                        checked={cfg.kuitansiFormFeed}
                        onChange={(e) =>
                          perbarui({ kuitansiFormFeed: e.target.checked })
                        }
                      />
                      Form Feed otomatis ke garis sobekan (continuous form)
                    </label>
                  </div>
                </div>
              ) : null}

              <Button
                variant="outline"
                size="sm"
                className="ml-auto h-8 gap-1.5 rounded-lg text-[12px]"
                disabled={!cfg.printer.kuitansi || tesBusy === "kuitansi"}
                onClick={tesKuitansi}
              >
                {tesBusy === "kuitansi" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                Tes cetak kuitansi
              </Button>
            </div>
          </div>

          {/* 2. Label Barcode -> Zebra ZD230 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
            <PilihPrinterField
              icon={Tag}
              label="2. Label Barcode Spesimen (50 × 25 mm)"
              hint="Disarankan: Zebra ZD230 (203 dpi) — memakai isi & ukuran dari Pengaturan Barcode Label"
              value={cfg.printer.label}
              daftar={qzState.printers}
              onChange={(v) => ubahPrinter("label", v)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                {[
                  { value: "zpl", label: "RAW ZPL II (Zebra tajam)" },
                  { value: "pdf", label: "Grafis PDF" },
                ].map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => perbarui({ modeLabel: m.value })}
                    className={cn(
                      "px-3 py-1.5 text-[12px] font-semibold transition-colors",
                      cfg.modeLabel === m.value
                        ? "bg-sky-700 text-white"
                        : "text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto h-8 gap-1.5 rounded-lg text-[12px]"
                disabled={!cfg.printer.label || tesBusy === "label"}
                onClick={tesLabel}
              >
                {tesBusy === "label" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Tag className="h-3.5 w-3.5" />
                )}
                Tes cetak label
              </Button>
            </div>
          </div>

          {/* 3. Dokumen A4 -> Epson L3210 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
            <PilihPrinterField
              icon={FileText}
              label="3. Dokumen A4 (Persetujuan Tindakan, Lembar Hasil, Surat Keterangan, Klaim)"
              hint="Disarankan: Epson L3210 Series (Inkjet / Laser A4)"
              value={cfg.printer.dokumen}
              daftar={qzState.printers}
              onChange={(v) => ubahPrinter("dokumen", v)}
            />
            <div className="mt-3 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-lg text-[12px]"
                disabled={!cfg.printer.dokumen || tesA4}
                onClick={() => {
                  if (!cfg.aktif) perbarui({ aktif: true });
                  setTesA4(true);
                }}
              >
                <FileText className="h-3.5 w-3.5" />
                Tes cetak A4
              </Button>
            </div>
          </div>

          {/* 4. Tiket Antrean (opsional) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
            <PilihPrinterField
              icon={Ticket}
              label="4. Tiket Antrean (Opsional)"
              hint="Khusus komputer kiosk antrean bila memakai printer struk thermal 58/80 mm"
              value={cfg.printer.antrean}
              daftar={qzState.printers}
              onChange={(v) => ubahPrinter("antrean", v)}
            />
          </div>
        </div>
      </section>

      {/* Kartu 3: Sertifikat QZ Tray — hilangkan popup Allow/Block permanen */}
      <section className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/70 to-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[14px] font-extrabold text-slate-900">
                Hilangkan Popup &ldquo;Allow / Block&rdquo; QZ Tray Permanen
                (Gratis)
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-600">
                Server LIS sudah menandatangani setiap perintah cetak secara
                otomatis (RSA-SHA512). Pasang sertifikat di bawah ini{" "}
                <b>1 kali saja</b> di setiap PC loket agar QZ Tray langsung
                mencetak tanpa popup.
              </p>
              {certLoading ? (
                <p className="mt-1.5 text-[11.5px] text-slate-400">
                  Memuat info sertifikat…
                </p>
              ) : cert ? (
                <p className="tnum mt-1.5 text-[11.5px] font-medium text-emerald-800">
                  Sertifikat aktif · berlaku hingga {cert.valid_to} · SHA-256{" "}
                  {cert.fingerprint?.slice(0, 23)}…
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="h-9 gap-1.5 rounded-xl text-[12.5px]"
              disabled={!cert?.cert_pem}
              onClick={unduhInstallerBat}
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Installer Windows (.bat)
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 rounded-xl text-[12.5px]"
              disabled={!cert?.cert_pem}
              onClick={unduhCertPem}
            >
              Unduh override.crt
            </Button>
            {admin ? (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 rounded-xl text-[12px] text-slate-600"
                disabled={regenBusy}
                onClick={buatUlangCert}
              >
                {regenBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Buat ulang sertifikat
              </Button>
            ) : null}
          </div>
        </div>

        <ol className="mt-3 list-decimal space-y-1 pl-5 text-[12px] leading-relaxed text-slate-700">
          <li>
            Pastikan <b>QZ Tray</b> sudah terpasang di PC Windows (unduh gratis
            di{" "}
            <a
              href="https://qz.io/download/"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-sky-700 underline"
            >
              qz.io/download
            </a>
            ).
          </li>
          <li>
            Klik <b>Unduh Installer Windows (.bat)</b>, lalu klik kanan file
            tersebut dan pilih <b>Run as administrator</b>. Skrip akan menyalin{" "}
            <code>override.crt</code> dan memulai ulang QZ Tray otomatis.
          </li>
          <li>
            Kembali ke halaman ini lalu klik <b>Hubungkan &amp; muat printer</b>.
            Pada popup pertama (perisai <b>hijau</b>), centang{" "}
            <b>Remember this decision</b> lalu klik <b>Allow</b> (cukup 1× per
            PC — setelah itu 0 popup selamanya). Pilih printer untuk tiap jenis
            dokumen (atau klik <b>Deteksi otomatis</b>) dan centang{" "}
            <b>Aktifkan cetak langsung QZ Tray</b>.
          </li>
        </ol>
      </section>

      <PrintArea
        aktif={tesA4}
        page="A4"
        jenis="dokumen"
        onSelesai={() => setTesA4(false)}
      >
        <div className="p-8 text-black">
          <h1 className="text-xl font-bold">Uji Cetak Dokumen A4 · QZ Tray</h1>
          <p className="mt-2 text-sm">
            {settingLab?.kop_3 ||
              "UPTD Laboratorium Kesehatan Kabupaten Purwakarta"}
          </p>
          <p className="mt-4 text-sm">
            Printer target: <b>{cfg.printer.dokumen || "(dialog browser)"}</b>
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Jika halaman ini keluar langsung tanpa dialog cetak browser dan
            tanpa popup QZ Tray, pengaturan cetak dokumen A4 sudah berhasil.
          </p>
        </div>
      </PrintArea>
    </div>
  );
}
