import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import { tandaiManualPcareFn } from "@/lib/pcare-fns";

/** Tandai order sudah diinput manual di PCare. */
export function DialogTandaiManual({ order, open, onOpenChange, onSaved }) {
  const simpan = useServerFn(tandaiManualPcareFn);
  const [noKunjungan, setNoKunjungan] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNoKunjungan(order?.pcare_no_kunjungan || "");
    setCatatan("");
  }, [open, order]);

  async function kirim() {
    if (!noKunjungan.trim()) {
      toast.error("Nomor kunjungan PCare wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          order_id: order.id,
          no_kunjungan: noKunjungan.trim(),
          catatan: catatan.trim(),
        },
      });
      toast.success("Order ditandai sebagai entri manual PCare");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menandai entri manual");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tandai entri manual PCare</DialogTitle>
          <DialogDescription>
            {order?.no_lab} · {order?.nama_pasien} — dipakai bila pelayanan sudah diinput langsung
            di aplikasi PCare.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5">
          <Field label="No. kunjungan PCare" required hint="Salin dari aplikasi PCare.">
            <Input
              value={noKunjungan}
              maxLength={60}
              onChange={(e) => setNoKunjungan(e.target.value)}
            />
          </Field>
          <Field label="Catatan">
            <Textarea
              rows={3}
              maxLength={500}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: diinput manual oleh petugas PCare"
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}