import { useEffect, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Tandai salah kirim — alasan wajib dan konfirmasi ketik No. Lab. */
export function DialogKoreksi({ open, onOpenChange, data, onConfirm }) {
  const [alasan, setAlasan] = useState("");
  const [ketik, setKetik] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setAlasan("");
      setKetik("");
      setBusy(false);
    }
  }, [open]);

  if (!data) return null;

  const cocok = alasan.trim().length >= 5 && ketik.trim() === data.order.no_lab;

  async function kirim() {
    setBusy(true);
    try {
      await onConfirm({ alasan: alasan.trim(), konfirmasi: ketik.trim() });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <ShieldAlert className="h-4 w-4 text-red-600" />
            Tandai salah kirim
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            DiagnosticReport, Observation, dan ServiceRequest order {data.order.no_lab} akan diubah
            menjadi <span className="font-semibold">entered-in-error</span> di {data.lingkungan_label}.
            Data tidak dihapus, hanya dinyatakan tidak berlaku.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5">
          <Field label="Alasan salah kirim" required hint="Minimal 5 karakter, tercatat di log.">
            <Textarea
              rows={3}
              maxLength={500}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: order terkirim ke pasien yang salah"
            />
          </Field>
          <Field label={`Ketik No. Lab (${data.order.no_lab}) untuk konfirmasi`} required>
            <Input
              value={ketik}
              onChange={(e) => setKetik(e.target.value)}
              placeholder={data.order.no_lab}
              autoComplete="off"
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            size="sm"
            className="gap-1.5 bg-red-600 text-white hover:bg-red-700"
            disabled={busy || !cocok}
            onClick={kirim}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {busy ? "Memproses…" : "Tandai salah kirim"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}