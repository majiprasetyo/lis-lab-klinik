import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggalWaktu } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Konfirmasi PUT DiagnosticReport: jumlah result, JSON lengkap, dan ketik No. Lab. */
export function DialogPerbaruiDr({ open, onOpenChange, data, galat, hasil, onConfirm }) {
  const [ketik, setKetik] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setKetik("");
      setBusy(false);
    }
  }, [open]);

  const produksi = data?.lingkungan === "production";
  const cocok = !!data && ketik.trim() === data.order.no_lab;
  const result = data?.resource?.result?.length || 0;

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
      toast.success("JSON DiagnosticReport disalin");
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
          <DialogTitle className="text-[15px]">Perbarui DiagnosticReport</DialogTitle>
          <DialogDescription className="text-[12px]">
            PUT /DiagnosticReport/{data?.dr_id || "—"} memakai ID dan identifier yang sama. Tidak ada
            POST Observation atau DiagnosticReport baru.
          </DialogDescription>
        </DialogHeader>

        {!data ? (
          <p className="flex items-start gap-1.5 rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[12px] text-yellow-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {galat || "Pratinjau DiagnosticReport belum termuat. Tutup dialog lalu coba lagi."}
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={produksi ? "purple" : "blue"}>{data.lingkungan_label}</StatusBadge>
              <StatusBadge tone="gray">No. Lab {data.order.no_lab}</StatusBadge>
              <StatusBadge tone="gray">DiagnosticReport {data.dr_id}</StatusBadge>
              <StatusBadge tone={result ? "green" : "red"}>{result} result</StatusBadge>
            </div>

            <div className="rounded border border-border bg-muted/40 px-2.5 py-2 text-[11.5px] leading-snug">
              <p>
                Observation tersimpan:{" "}
                <span className="tnum font-semibold">{data.jumlah_observation}</span>
                {" · "}tercatat di DiagnosticReport terakhir:{" "}
                <span className="tnum font-semibold">{data.jumlah_tercatat}</span>
                {data.belum_tercakup ? (
                  <>
                    {" · "}belum tercakup:{" "}
                    <span className="tnum font-semibold text-red-700">{data.belum_tercakup}</span>
                  </>
                ) : null}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Cek terakhir:{" "}
                {data.cek_waktu
                  ? `${formatTanggalWaktu(data.cek_waktu)}${
                      data.cek_status ? ` · status ${data.cek_status}` : ""
                    }`
                  : "belum pernah dicek"}
              </p>
            </div>

            {galat ? (
              <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {galat}
              </p>
            ) : null}

            {data.pesan ? (
              <p className="flex items-start gap-1.5 rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[12px] text-yellow-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {data.pesan}
              </p>
            ) : null}

            {produksi ? (
              <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-snug text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Lingkungan Production. DiagnosticReport pasien ini akan diperbarui di SATUSEHAT.
              </p>
            ) : null}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  JSON yang dikirim (PUT /DiagnosticReport/{data.dr_id})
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
              <pre className="max-h-56 overflow-auto rounded border border-border bg-slate-950 p-2.5 text-[11px] leading-relaxed text-slate-100">
                {data.resource
                  ? JSON.stringify(data.resource, null, 2)
                  : "Resource belum dapat disusun — belum ada DiagnosticReport tersimpan."}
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
        )}

        {hasil ? (
          <div
            className={`flex items-start gap-1.5 rounded border px-2.5 py-2 text-[12px] leading-snug ${
              hasil.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {hasil.ok ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {hasil.ok ? "Berhasil" : "Gagal"}
                {hasil.http_status ? ` · HTTP ${hasil.http_status}` : ""}
                {hasil.status_label ? ` · status pengiriman ${hasil.status_label}` : ""}
              </p>
              <p>{hasil.pesan}</p>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={busy || !data?.boleh || !cocok}
            onClick={kirim}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {busy ? "Memperbarui…" : "Perbarui DiagnosticReport"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}