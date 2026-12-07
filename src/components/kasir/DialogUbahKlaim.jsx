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
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { ubahKlaimBpjsFn } from "@/lib/server-fns";

/** Ubah status klaim tersimpan, nomor FPK, tanggal ajuan, dan catatan. */
export function DialogUbahKlaim({ klaim, onOpenChange, onSaved }) {
  const simpanFn = useServerFn(ubahKlaimBpjsFn);
  const [form, setForm] = useState({ status: "draf", nomor_fpk: "", tanggal_ajukan: "", catatan: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!klaim) return;
    setForm({
      status: klaim.status || "draf",
      nomor_fpk: klaim.nomor_fpk || "",
      tanggal_ajukan: String(klaim.tanggal_ajukan || "").slice(0, 10),
      catatan: klaim.catatan || "",
    });
  }, [klaim]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpan() {
    setBusy(true);
    try {
      await simpanFn({ data: { id: klaim.id, ...form } });
      toast.success("Status klaim diperbarui.");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal memperbarui status klaim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(klaim)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ubah status klaim</DialogTitle>
          <DialogDescription>
            Periode {klaim?.periode} · total Rp {Number(klaim?.total || 0).toLocaleString("id-ID")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Status klaim" required>
            <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="draf">Draf</option>
              <option value="diajukan">Diajukan</option>
              <option value="dibayar">Dibayar</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nomor FPK" hint="Nomor berkas klaim dari BPJS.">
              <Input
                value={form.nomor_fpk}
                maxLength={120}
                onChange={(e) => set("nomor_fpk", e.target.value)}
              />
            </Field>
            <Field label="Tanggal ajukan">
              <Input
                type="date"
                value={form.tanggal_ajukan}
                onChange={(e) => set("tanggal_ajukan", e.target.value)}
              />
            </Field>
          </div>
          <Field label="Catatan">
            <Textarea
              rows={3}
              value={form.catatan}
              maxLength={1000}
              onChange={(e) => set("catatan", e.target.value)}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={simpan} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}