import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, Loader2, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PrintArea } from "@/components/common/PrintArea";
import { HasilCetak } from "@/components/order/HasilCetak";
import { base44 } from "@/api/base44Client";
import { catatCetakFn, muatCetakFn } from "@/lib/server-fns";
import { unduhPdfA4 } from "@/lib/cetak-pdf";

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tunggu semua gambar (QR, logo) selesai dimuat agar tidak kosong di PDF. */
async function tungguGambar(node) {
  const gambar = [...node.querySelectorAll("img")];
  await Promise.all(
    gambar.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((res) => {
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
            setTimeout(res, 3000);
          })
    )
  );
}

/** Pratinjau lembar hasil + unduh PDF A4 / cetak. Setiap aksi tercatat di PrintLog. */
export function CetakHasilDialog({ open, onOpenChange, orderId, onPrinted }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cetakAktif, setCetakAktif] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const pdfRef = useRef(null);

  const muat = useServerFn(muatCetakFn);
  const catat = useServerFn(catatCetakFn);

  useEffect(() => {
    if (!open) {
      setJob(null);
      setCetakAktif(false);
      return;
    }
    let alive = true;
    setLoading(true);
    muat({ data: { order_id: orderId } })
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((err) => toast.error(err?.message || "Gagal memuat data hasil"))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, orderId, muat]);

  useEffect(() => {
    const uri = data?.setting?.logo;
    if (!uri) {
      setLogoUrl("");
      return;
    }
    let alive = true;
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: uri })
      .then((r) => {
        if (alive) setLogoUrl(r.signed_url);
      })
      .catch(() => {
        if (alive) setLogoUrl("");
      });
    return () => {
      alive = false;
    };
  }, [data?.setting?.logo]);

  async function siapkan() {
    if (busy) return null;
    setBusy(true);
    try {
      const res = await catat({ data: { order_id: orderId } });
      setJob(res);
      onPrinted?.();
      return res;
    } catch (err) {
      toast.error(err?.message || "Gagal mencatat cetakan");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function unduh() {
    const res = await siapkan();
    if (!res) return;
    await tunggu(350);
    if (!pdfRef.current) {
      toast.error("Lembar hasil belum siap, coba lagi.");
      return;
    }
    try {
      await tungguGambar(pdfRef.current);
      await unduhPdfA4(pdfRef.current, `hasil-${data?.order?.no_lab || "lab"}.pdf`);
      toast.success("PDF hasil diunduh");
    } catch {
      toast.error("Gagal membuat PDF");
    }
  }

  async function cetak() {
    const res = await siapkan();
    if (!res) return;
    setCetakAktif(true);
  }

  const siap = { ...data, logoUrl };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] max-w-[860px] overflow-hidden">
          <DialogHeader>
            <DialogTitle>Cetak hasil laboratorium</DialogTitle>
            <DialogDescription>
              Lembar A4 dengan kop laboratorium dan QR verifikasi keaslian. Setiap cetakan
              tercatat, termasuk cetak ulang.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <p className="flex items-center gap-2 py-8 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Menyiapkan lembar hasil…
            </p>
          ) : !data ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Data hasil tidak dapat dimuat.
            </p>
          ) : (
            <>
              <div className="max-h-[58vh] overflow-auto rounded border border-border bg-slate-100 p-3">
                <div style={{ zoom: 0.72 }}>
                  <div className="mx-auto w-[794px] bg-white shadow-sm">
                    <HasilCetak data={siap} job={job} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  {data.jumlahCetak
                    ? `Sudah dicetak ${data.jumlahCetak} kali · terakhir ${data.printTerakhir?.dicetak_oleh_email || "—"}`
                    : "Belum pernah dicetak"}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-[12px]"
                    disabled={busy}
                    onClick={cetak}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak
                  </Button>
                  <Button
                    size="sm"
                    className="h-8 gap-1.5 text-[12px]"
                    disabled={busy}
                    onClick={unduh}
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Unduh PDF
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {job ? (
        <div
          ref={pdfRef}
          aria-hidden="true"
          style={{ position: "fixed", left: "-10000px", top: 0, width: 794 }}
        >
          <HasilCetak data={siap} job={job} />
        </div>
      ) : null}

      <PrintArea aktif={cetakAktif} page="A4" onSelesai={() => setCetakAktif(false)}>
        <HasilCetak data={siap} job={job} />
      </PrintArea>
    </>
  );
}