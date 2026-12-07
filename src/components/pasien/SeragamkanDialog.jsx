import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { seragamkanPasienFn } from "@/lib/server-fns";

/** Alat admin: rapikan nama (kapital) & alamat (huruf awal kapital) semua pasien lama. */
export function SeragamkanDialog({ onDone }) {
  const jalankan = useServerFn(seragamkanPasienFn);
  const [open, setOpen] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState(null);

  async function proses() {
    setSibuk(true);
    try {
      const res = await jalankan({});
      setHasil(res);
      toast.success(`${res.berubah} data pasien dirapikan`);
      onDone?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyeragamkan data pasien");
    } finally {
      setSibuk(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-[12px]"
        onClick={() => {
          setHasil(null);
          setOpen(true);
        }}
      >
        <Sparkles className="h-3.5 w-3.5" />
        Seragamkan data pasien lama
      </Button>

      <Dialog open={open} onOpenChange={(v) => (sibuk ? null : setOpen(v))}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-[15px]">Seragamkan data pasien lama</DialogTitle>
            <DialogDescription className="text-[12px]">
              Nama pasien diubah menjadi HURUF KAPITAL, alamat dirapikan menjadi huruf awal
              kapital dengan singkatan baku (Kp., Jl., Ds., RT, RW…). Hanya data yang berbeda
              yang ditulis ulang.
            </DialogDescription>
          </DialogHeader>

          {hasil ? (
            <div className="rounded border border-emerald-200 bg-emerald-50 p-2.5 text-[12px] text-emerald-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Selesai
              </p>
              <p className="mt-1">
                {hasil.total} pasien diperiksa · <b>{hasil.berubah}</b> data dirapikan.
              </p>
            </div>
          ) : (
            <p className="rounded border border-dashed border-border bg-muted/50 px-2 py-1.5 text-[11px] text-muted-foreground">
              Proses ini tidak mengubah NIK, tanggal lahir, atau nomor rekam medis.
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" disabled={sibuk} onClick={() => setOpen(false)}>
              {hasil ? "Tutup" : "Batal"}
            </Button>
            {hasil ? null : (
              <Button size="sm" disabled={sibuk} onClick={proses}>
                {sibuk ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Jalankan
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}