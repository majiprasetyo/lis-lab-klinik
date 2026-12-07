import { useEffect, useState } from "react";
import { AlertTriangle, Copy, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatTanggalWaktu } from "@/lib/format";

function BarisWaktu({ label, nilai, keterangan }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-border py-1 last:border-0">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-foreground">{label}</p>
        <p className="text-[10.5px] text-muted-foreground">{keterangan}</p>
      </div>
      <p className="tnum shrink-0 text-[12px] font-semibold">
        {nilai ? `${formatTanggalWaktu(nilai)} WIB` : "—"}
      </p>
    </div>
  );
}

/** Konfirmasi PUT Encounter → finished: tiga waktu asli, JSON, dan ketik No. Lab. */
export function DialogSelesaikanKunjungan({ open, onOpenChange, data, onConfirm }) {
  const [ketik, setKetik] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setKetik("");
      setBusy(false);
    }
  }, [open]);

  if (!data) return null;

  const produksi = data.lingkungan === "production";
  const kurang = data.kurang || [];
  const cocok = ketik.trim() === data.order.no_lab;

  async function kirim() {
    setBusy(true);
    try {
      await onConfirm(ketik.trim());
    } finally {
      setBusy(false);
    }
  }

  async function salin() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data.resource, null, 2));
      toast.success("JSON Encounter disalin");
    } catch {
      toast.error("Gagal menyalin JSON");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[88vh] overflow-y-auto sm:max-w-2xl"
        onInteractOutside={(e) => {
          if (busy) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-[15px]">
            Selesaikan kunjungan · Encounter finished
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            PUT /Encounter/{data.encounter_id || "—"} memakai ID yang sama. Tidak ada pengiriman
            otomatis — data terkirim hanya setelah dikonfirmasi.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={produksi ? "purple" : "blue"}>{data.lingkungan_label}</StatusBadge>
            <StatusBadge tone="gray">No. Lab {data.order.no_lab}</StatusBadge>
            <StatusBadge tone="gray">Encounter {data.encounter_id}</StatusBadge>
            {data.diagnosis.kode ? (
              <StatusBadge tone="gray">
                Diagnosis {data.diagnosis.kode}
                {data.diagnosis.display ? ` · ${data.diagnosis.display}` : ""}
              </StatusBadge>
            ) : null}
          </div>

          <div className="rounded border border-border bg-muted/40 px-2.5 py-1.5">
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Waktu dari data asli order
            </p>
            <BarisWaktu
              label="Datang"
              keterangan="Waktu pendaftaran order"
              nilai={data.waktu.datang}
            />
            <BarisWaktu
              label="Mulai dilayani"
              keterangan="Pengambilan spesimen paling awal"
              nilai={data.waktu.mulai}
            />
            <BarisWaktu
              label="Selesai"
              keterangan="Validasi hasil paling akhir"
              nilai={data.waktu.selesai}
            />
          </div>

          {kurang.length ? (
            <ul className="space-y-1 rounded border border-red-200 bg-red-50 px-2.5 py-2">
              {kurang.map((k) => (
                <li key={k.kode} className="flex items-start gap-1.5 text-[12px] text-red-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {k.pesan}
                </li>
              ))}
            </ul>
          ) : null}

          {produksi ? (
            <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-snug text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Lingkungan Production. Encounter pasien ini akan diubah menjadi finished di SATUSEHAT.
            </p>
          ) : null}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                JSON yang dikirim (PUT /Encounter/{data.encounter_id})
              </p>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-[11px]"
                disabled={!data.resource}
                onClick={salin}
              >
                <Copy className="h-3 w-3" />
                Salin
              </Button>
            </div>
            <pre className="max-h-64 overflow-auto rounded border border-border bg-slate-950 p-2.5 text-[11px] leading-relaxed text-slate-100">
              {data.resource
                ? JSON.stringify(data.resource, null, 2)
                : "Resource belum dapat disusun — lengkapi kekurangan di atas."}
            </pre>
          </div>

          <Field
            label={`Ketik No. Lab (${data.order.no_lab}) untuk konfirmasi`}
            required
            hint="Wajib sama persis agar tombol aktif."
          >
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
            className="gap-1.5"
            disabled={busy || !cocok || !data.boleh}
            onClick={kirim}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            {busy ? "Mengirim…" : "Tandai selesai"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}