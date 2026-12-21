import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Ban, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { batalkanKonsulFn } from "@/lib/server-fns";

/** Dokter membatalkan konsul beserta alasannya. */
export function BatalKonsulDialog({ order, onSelesai }) {
  const batalkan = useServerFn(batalkanKonsulFn);
  const [open, setOpen] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [saving, setSaving] = useState(false);

  async function kirim() {
    setSaving(true);
    try {
      await batalkan({ data: { order_id: order.id, alasan } });
      toast.success("Konsultasi dibatalkan");
      setOpen(false);
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Gagal membatalkan konsultasi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[12px] text-red-600">
          <Ban className="h-3.5 w-3.5" />
          Batalkan konsultasi
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Batalkan konsultasi {order.no_lab}?</DialogTitle>
          <DialogDescription>
            Order akan berstatus batal dan tidak dilanjutkan ke pemeriksaan. Tuliskan alasan
            pembatalan untuk jejak audit.
          </DialogDescription>
        </DialogHeader>
        <QuickTextTextarea
          kunci="konsul.alasan_batal"
          rows={3}
          value={alasan}
          onChange={setAlasan}
          placeholder="Contoh: pasien menolak pemeriksaan dan pulang"
        />
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setOpen(false)} disabled={saving}>
            Kembali
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={kirim}
            disabled={saving || alasan.trim().length < 5}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Ya, batalkan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}