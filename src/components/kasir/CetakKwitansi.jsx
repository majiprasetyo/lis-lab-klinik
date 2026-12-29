import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PrintArea } from "@/components/common/PrintArea";
import { Kwitansi } from "@/components/kasir/Kwitansi";
import { base44 } from "@/api/base44Client";
import { catatCetakKwitansiFn } from "@/lib/server-fns";
import { labelSalinan } from "@/lib/kasir";
import { formatTanggalWaktu } from "@/lib/format";
import { CetakCepatRaw } from "@/components/kasir/CetakCepatRaw";
import {
  bacaPengaturanPrinter,
  cetakRawBytesQz,
  kuitansiRawAktif,
  simpanPengaturanPrinter,
} from "@/lib/qz-tray";
import { buatKuitansiEscp, escpKeTeks, siapkanLogoEscp } from "@/lib/qz-escp";

/** Ukuran kertas terakhir disimpan per komputer (loket thermal tidak perlu memilih ulang). */
const KUNCI_UKURAN = "lis.kwitansi.ukuran";

export function ukuranKwitansiTersimpan() {
  try {
    const v = window.localStorage.getItem(KUNCI_UKURAN);
    if (v === "thermal" || v === "cf_95x11") return v;
    return "a5";
  } catch {
    return "a5";
  }
}

/** Nama cara cetak kuitansi yang berlaku di komputer ini. */
export function labelCetakKwitansi() {
  if (kuitansiRawAktif()) return "dot matrix";
  return { thermal: "Struk 80mm", cf_95x11: 'CF 9,5"×11"' }[ukuranKwitansiTersimpan()] || "A5";
}

/** Tunggu gambar logo termuat (maks. 1 detik) agar tidak hilang saat cetak otomatis. */
function tungguGambar(url) {
  if (!url || typeof Image === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    const batas = setTimeout(resolve, 1000);
    const selesai = () => {
      clearTimeout(batas);
      resolve();
    };
    img.onload = selesai;
    img.onerror = selesai;
    img.src = url;
  });
}

/** Pratinjau & cetak kwitansi (A5 atau struk thermal 80mm). Setiap cetak dicatat. */
export function CetakKwitansi({
  open,
  onOpenChange,
  autoCetak = false,
  onAutoCetakSelesai,
  payment,
  order,
  setting,
  onDicetak,
}) {
  const catatFn = useServerFn(catatCetakKwitansiFn);
  const [ukuran, setUkuran] = useState("a5");
  const [cetak, setCetak] = useState(null);
  const [busy, setBusy] = useState(false);
  // Setelan printer komputer ini; null bila kuitansi tidak dikirim RAW ke dot matrix.
  const [raw, setRaw] = useState(null);
  const bacaRaw = useCallback(
    () => setRaw(kuitansiRawAktif() ? bacaPengaturanPrinter() : null),
    [],
  );
  const [logoUrl, setLogoUrl] = useState("");
  const [logoSiap, setLogoSiap] = useState(false);
  const [logoRaw, setLogoRaw] = useState(null);
  const autoDipicuRef = useRef("");
  const onDicetakRef = useRef(onDicetak);
  onDicetakRef.current = onDicetak;
  const onAutoSelesaiRef = useRef(onAutoCetakSelesai);
  onAutoSelesaiRef.current = onAutoCetakSelesai;

  useEffect(() => {
    setUkuran(ukuranKwitansiTersimpan());
    bacaRaw();
  }, [open, bacaRaw]);

  useEffect(() => {
    let alive = true;
    if (!setting?.logo) {
      setLogoUrl("");
      setLogoSiap(true);
      return () => {
        alive = false;
      };
    }
    setLogoSiap(false);
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: setting.logo })
      .then((r) => {
        if (alive) setLogoUrl(r.signed_url);
      })
      .catch(() => {
        if (alive) setLogoUrl("");
      })
      .finally(() => {
        if (alive) setLogoSiap(true);
      });
    return () => {
      alive = false;
    };
  }, [setting?.logo]);

  // Logo versi titik dot matrix untuk pratinjau (sama persis dengan yang dikirim ke printer).
  useEffect(() => {
    let alive = true;
    setLogoRaw(null);
    if (raw?.kuitansiLogo && logoUrl) {
      siapkanLogoEscp(logoUrl, {
        kertas: raw.kuitansiKertas,
        printer: raw.printer.kuitansi,
      }).then((l) => alive && setLogoRaw(l));
    }
    return () => {
      alive = false;
    };
  }, [raw, logoUrl]);

  const jalankanCetak = useCallback(
    async (ukuranPakai, { otomatis = false } = {}) => {
      if (!payment?.id) return;
      setBusy(true);
      try {
        setUkuran(ukuranPakai);
        const [res] = await Promise.all([
          catatFn({ data: { payment_id: payment.id, ukuran: ukuranPakai } }),
          tungguGambar(logoUrl),
        ]);
        setCetak({
          ke: res.cetak_ke,
          token: res.token_verifikasi,
          ukuran: ukuranPakai,
          otomatis,
        });
        onDicetakRef.current?.();
      } catch (err) {
        toast.error(err?.message || "Gagal mencatat cetak kwitansi.");
        if (otomatis) onAutoSelesaiRef.current?.();
      } finally {
        setBusy(false);
      }
    },
    [catatFn, logoUrl, payment?.id],
  );

  useEffect(() => {
    if (!autoCetak) {
      autoDipicuRef.current = "";
      return;
    }
    if (!payment?.id || !logoSiap) return;
    if (autoDipicuRef.current === payment.id) return;
    autoDipicuRef.current = payment.id;
    jalankanCetak(kuitansiRawAktif() ? "cf_95x11" : ukuranKwitansiTersimpan(), {
      otomatis: true,
    });
  }, [autoCetak, payment?.id, logoSiap, jalankanCetak]);

  if (!payment) return null;

  const berikutnya = (Number(payment.cetak_ke) || 0) + 1;
  const salinan = labelSalinan(berikutnya);
  const riwayat = Array.isArray(payment.riwayat_cetak)
    ? payment.riwayat_cetak
    : [];
  const terakhir = riwayat[riwayat.length - 1];
  const kopKurang = [
    !setting?.logo && "logo",
    !setting?.alamat && "alamat",
    !setting?.telepon && "telepon",
  ].filter(Boolean);
  const ukuranCetak = cetak?.ukuran || ukuran;

  function pilihUkuran(v) {
    setUkuran(v);
    try {
      window.localStorage.setItem(KUNCI_UKURAN, v);
    } catch {
      /* penyimpanan lokal tidak tersedia — abaikan */
    }
  }

  function mulaiCetak() {
    return jalankanCetak(raw ? "cf_95x11" : ukuran, { otomatis: false });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Kuitansi {payment.no_kwitansi}</DialogTitle>
            <DialogDescription>
              Pratinjau kwitansi. Pilihan ukuran kertas diingat di komputer ini.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            {raw ? null : (
              <div className="inline-flex overflow-hidden rounded border border-input">
                {[
                  { value: "cf_95x11", label: 'CF 9,5"×11"' },
                  { value: "a5", label: "A5" },
                  { value: "thermal", label: "Struk 80mm" },
                ].map((u) => (
                  <button
                    key={u.value}
                    type="button"
                    onClick={() => pilihUkuran(u.value)}
                    className={`px-3 py-1.5 text-[12px] font-semibold ${
                      ukuran === u.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-white"
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            )}
            <Button size="sm" onClick={mulaiCetak} disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              {salinan ? `Cetak ${salinan.toLowerCase()}` : "Cetak"}
            </Button>
          </div>
          <CetakCepatRaw
            aktif={Boolean(raw)}
            printer={raw?.printer.kuitansi}
            kertas={raw?.kuitansiKertas}
            onKertas={(v) => {
              simpanPengaturanPrinter({ ...bacaPengaturanPrinter(), kuitansiKertas: v });
              bacaRaw();
            }}
            onAktif={bacaRaw}
          />

          {salinan ? (
            <p className="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-1.5 text-[12px] text-yellow-900">
              Kuitansi ini sudah pernah dicetak {berikutnya - 1}×
              {terakhir
                ? ` (terakhir ${formatTanggalWaktu(terakhir.waktu)} oleh ${
                    terakhir.oleh_nama || terakhir.oleh_email
                  })`
                : ""}
              . Cetakan berikutnya diberi cap <b>{salinan}</b> dan dicatat atas
              nama Anda.
            </p>
          ) : null}

          {kopKurang.length ? (
            <p className="flex items-start gap-1.5 rounded border border-border bg-muted/50 px-2.5 py-1.5 text-[12px] text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Kop kwitansi belum lengkap ({kopKurang.join(", ")}). Lengkapi di{" "}
                <Link
                  to="/pengaturan"
                  className="font-semibold text-primary underline"
                >
                  Pengaturan
                </Link>
                .
              </span>
            </p>
          ) : null}

          <div className="max-h-[60vh] overflow-auto rounded border border-border bg-slate-100 p-3">
            <div className="mx-auto w-fit bg-white shadow">
              {raw ? (
                <pre className="p-4 font-mono text-[12px] leading-[1.35] text-black">
                  {logoRaw ? (
                    <img
                      src={logoRaw.gambar}
                      alt="Logo"
                      className="mx-auto"
                      style={{
                        width: `${logoRaw.lebarInci * 72}px`,
                        height: `${logoRaw.tinggiInci * 72}px`,
                      }}
                    />
                  ) : null}
                  {escpKeTeks(
                    buatKuitansiEscp({
                      setting,
                      payment,
                      order,
                      salinanKe: berikutnya,
                      kertas: raw.kuitansiKertas,
                    }),
                  )}
                </pre>
              ) : (
                <Kwitansi
                  setting={setting}
                  payment={payment}
                  order={order}
                  logoUrl={logoUrl}
                  ukuran={ukuran}
                  salinanKe={berikutnya}
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PrintArea
        aktif={Boolean(cetak)}
        jenis="kuitansi"
        cetakQz={async (printer) => {
          const cfg = bacaPengaturanPrinter();
          if (cfg.modeKuitansi !== "escp") return false;
          const logoBytes =
            cfg.kuitansiLogo && logoUrl
              ? (await siapkanLogoEscp(logoUrl, { kertas: cfg.kuitansiKertas, printer }))?.bytes
              : null;
          const bytes = buatKuitansiEscp({
            setting,
            payment,
            order,
            salinanKe: cetak?.ke,
            logoBytes,
            kertas: cfg.kuitansiKertas,
            formFeed: cfg.kuitansiFormFeed,
          });
          await cetakRawBytesQz(printer, bytes);
          return true;
        }}
        onSelesai={() => {
          const wasOtomatis = Boolean(cetak?.otomatis);
          setCetak(null);
          if (wasOtomatis) onAutoSelesaiRef.current?.();
        }}
        page={
          ukuranCetak === "cf_95x11"
            ? "9.5in 11in"
            : ukuranCetak === "a5"
              ? "A5"
              : "80mm 200mm"
        }
      >
        {cetak ? (
          <Kwitansi
            setting={setting}
            payment={payment}
            order={order}
            logoUrl={logoUrl}
            ukuran={ukuranCetak}
            salinanKe={cetak.ke}
            token={cetak.token}
          />
        ) : null}
      </PrintArea>
    </>
  );
}
