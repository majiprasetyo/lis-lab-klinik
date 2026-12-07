import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { terimaSpesimenFn } from "@/lib/server-fns";

export function TerimaDialog({ open, onOpenChange, specimen, onSaved }) {
  const terima = useServerFn(terimaSpesimenFn);
  const [kondisi, setKondisi] = useState("baik");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKondisi("baik");
    setCatatan("");
  }, [open, specimen?.id]);

  async function simpan() {
    setSaving(true);
    try {
      await terima({
        data: { id: specimen.id, kondisi, catatan_kondisi: catatan.trim() },
      });
      toast.success(`Spesimen ${specimen.barcode} diterima`);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menerima spesimen");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Terima spesimen</DialogTitle>
          <DialogDescription className="text-[12px]">
            <span className="tnum font-semibold">{specimen?.barcode}</span> ·{" "}
            {specimen?.jenis_spesimen}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Kondisi spesimen" required>
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={kondisi}
              onChange={(e) => setKondisi(e.target.value)}
            >
              <option value="baik">Baik</option>
              <option value="tidak_baik">Tidak baik</option>
            </select>
          </Field>
          <Field label="Catatan kondisi">
            <QuickTextTextarea
              kunci="spesimen.catatan_kondisi"
              rows={2}
              value={catatan}
              onChange={setCatatan}
              placeholder="Contoh: tabung tidak penuh, hemolisis ringan…"
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" disabled={saving} onClick={simpan}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Terima
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}