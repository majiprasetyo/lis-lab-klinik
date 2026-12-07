import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Send } from "lucide-react";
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

const JUDUL = {
  kirim: "Kirim ke SATUSEHAT",
  ulang: "Kirim ulang yang gagal",
  koreksi: "Kirim koreksi hasil",
};

function samarkan(nama) {
  return String(nama || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((kata) => `${kata[0]}${"*".repeat(Math.max(2, kata.length - 1))}`)
    .join(" ");
}

/** Konfirmasi pengiriman: ringkasan resource + ketik No Lab untuk Production. */
export function DialogKirim({ open, onOpenChange, data, mode, onConfirm, progres }) {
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
  const wajibKetik = produksi || mode === "koreksi";
  const cocok = !wajibKetik || ketik.trim() === data.order.no_lab;

  async function kirim() {
    setBusy(true);
    try {
      await onConfirm(wajibKetik ? ketik.trim() : data.order.no_lab);
    } finally {
      setBusy(false);
    }
  }

  const totalProgres = progres?.total || 0;
  const persen = totalProgres
    ? Math.min(100, Math.round(((progres?.selesai || 0) / totalProgres) * 100))
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={(e) => {
          if (busy) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-[15px]">{JUDUL[mode] || JUDUL.kirim}</DialogTitle>
          <DialogDescription className="text-[12px]">
            Periksa ringkasan berikut. Tindakan ini mengirim data ke SATUSEHAT{" "}
            {data.lingkungan_label}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={produksi ? "purple" : "blue"}>{data.lingkungan_label}</StatusBadge>
            <StatusBadge tone="gray">No. Lab {data.order.no_lab}</StatusBadge>
            <StatusBadge tone="gray">Pasien {samarkan(data.order.nama_pasien)}</StatusBadge>
          </div>

          <div className="rounded border border-border bg-muted/40 px-2.5 py-2 text-[12px]">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Resource yang dikirim
            </p>
            {mode === "koreksi" ? (
              <p className="text-foreground">
                Observation hasil koreksi ({data.pengiriman.jumlah_revisi}) dan DiagnosticReport
                versi baru — memakai ID SATUSEHAT yang sama.
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-foreground">
                <li>Encounter · {data.ringkasan.encounter}</li>
                <li>ServiceRequest · {data.ringkasan.service_request}</li>
                <li>Specimen · {data.ringkasan.specimen}</li>
                <li>Observation · {data.ringkasan.observation}</li>
                <li>DiagnosticReport · {data.ringkasan.diagnostic_report}</li>
              </ul>
            )}
          </div>

          {produksi ? (
            <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-snug text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Lingkungan Production. Data pasien akan terkirim sungguhan dan tidak dapat ditarik
              kembali, hanya dapat ditandai salah kirim.
            </p>
          ) : null}

          <Field
            label={`Ketik No. Lab (${data.order.no_lab}) untuk konfirmasi`}
            required={wajibKetik}
            hint={
              wajibKetik
                ? "Wajib sama persis agar tombol kirim aktif."
                : "Opsional di Sandbox — boleh langsung kirim."
            }
          >
            <Input
              value={ketik}
              onChange={(e) => setKetik(e.target.value)}
              placeholder={data.order.no_lab}
              autoComplete="off"
            />
          </Field>

          {busy && totalProgres ? (
            <div className="rounded border border-border bg-muted/40 px-2.5 py-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-foreground">Mengirim per batch…</span>
                <span className="tnum text-muted-foreground">
                  {progres?.selesai || 0} / {totalProgres}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-border">
                <div className="h-full bg-primary transition-all" style={{ width: `${persen}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Resource dikirim bertahap 10 per permintaan agar tidak melewati batas waktu server.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={busy || !cocok}
            onClick={kirim}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {busy ? "Mengirim…" : JUDUL[mode] || JUDUL.kirim}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}