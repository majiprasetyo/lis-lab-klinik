import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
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

/** Pratinjau & cetak kwitansi (A5 atau struk thermal 80mm). */
export function CetakKwitansi({ open, onOpenChange, payment, setting }) {
  const [ukuran, setUkuran] = useState("a5");
  const [cetak, setCetak] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");

  useEffect(() => {
    let alive = true;
    if (!setting?.logo) {
      setLogoUrl("");
      return () => {
        alive = false;
      };
    }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: setting.logo })
      .then((r) => alive && setLogoUrl(r.signed_url))
      .catch(() => alive && setLogoUrl(""));
    return () => {
      alive = false;
    };
  }, [setting?.logo]);

  if (!payment) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Kwitansi {payment.no_kwitansi}</DialogTitle>
            <DialogDescription>
              Pratinjau kwitansi. Pilih ukuran kertas lalu cetak atau simpan sebagai PDF.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded border border-input">
              {[
                { value: "a5", label: "A5" },
                { value: "thermal", label: "Struk 80mm" },
              ].map((u) => (
                <button
                  key={u.value}
                  type="button"
                  onClick={() => setUkuran(u.value)}
                  className={`px-3 py-1.5 text-[12px] font-semibold ${
                    ukuran === u.value ? "bg-primary text-primary-foreground" : "bg-white"
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
            <Button size="sm" onClick={() => setCetak(true)}>
              <Printer className="h-4 w-4" /> Cetak
            </Button>
          </div>

          <div className="max-h-[60vh] overflow-auto rounded border border-border bg-slate-100 p-3">
            <div className="mx-auto w-fit bg-white shadow">
              <Kwitansi setting={setting} payment={payment} logoUrl={logoUrl} ukuran={ukuran} />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PrintArea
        aktif={cetak}
        onSelesai={() => setCetak(false)}
        page={ukuran === "a5" ? "A5" : "80mm 200mm"}
      >
        <Kwitansi setting={setting} payment={payment} logoUrl={logoUrl} ukuran={ukuran} />
      </PrintArea>
    </>
  );
}