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
import { daftarAktif } from "@/lib/lab-api";
import { tolakSpesimenFn } from "@/lib/server-fns";

export function TolakDialog({ open, onOpenChange, specimen, onSaved }) {
  const tolak = useServerFn(tolakSpesimenFn);
  const [alasanList, setAlasanList] = useState([]);
  const [alasan, setAlasan] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAlasan("");
    setCatatan("");
    daftarAktif("RejectionReason", { aktif: true }, { sort: "urutan", limit: 100 })
      .then(setAlasanList)
      .catch(() => setAlasanList([]));
  }, [open]);

  async function simpan() {
    if (!alasan) {
      toast.error("Pilih alasan penolakan");
      return;
    }
    if (!catatan.trim()) {
      toast.error("Catatan penolakan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await tolak({
        data: { id: specimen.id, alasan_tolak: alasan, catatan_tolak: catatan.trim() },
      });
      toast.success("Spesimen ditolak — order ditandai perlu sampel ulang");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menolak spesimen");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Tolak spesimen</DialogTitle>
          <DialogDescription className="text-[12px]">
            <span className="tnum font-semibold">{specimen?.barcode}</span> ·{" "}
            {specimen?.jenis_spesimen}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Alasan penolakan" required>
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
            >
              <option value="">Pilih alasan…</option>
              {alasanList.map((a) => (
                <option key={a.id} value={a.nama}>
                  {a.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Catatan" required hint="Jelaskan kondisi spesimen yang ditolak.">
            <QuickTextTextarea
              kunci="spesimen.catatan_tolak"
              rows={3}
              value={catatan}
              onChange={setCatatan}
              placeholder="Contoh: volume kurang dari 1 mL, tabung bocor…"
            />
          </Field>
          {!alasanList.length ? (
            <p className="text-[11px] text-muted-foreground">
              Belum ada alasan penolakan aktif — tambahkan di menu Alasan Penolakan.
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button variant="destructive" size="sm" disabled={saving} onClick={simpan}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Tolak spesimen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}