import { AlertTriangle, CheckCircle2, Eye, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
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

function Baris({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1 last:border-0">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="tnum text-right text-[12px] font-semibold">{children}</span>
    </div>
  );
}

function DaftarId({ ids, kosong }) {
  if (!ids?.length) {
    return <p className="text-[11.5px] text-muted-foreground">{kosong}</p>;
  }
  return (
    <div className="max-h-40 overflow-auto rounded border border-border bg-muted/40 px-2 py-1">
      {ids.map((id) => (
        <p key={id} className="font-mono text-[10.5px] leading-relaxed">
          {id}
        </p>
      ))}
    </div>
  );
}

/** Hasil cek langsung (GET) DiagnosticReport & Encounter — tanpa mengubah data apa pun. */
export function DialogCekDr({ open, onOpenChange, data, memuat, onUlang }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Cek di SATUSEHAT</DialogTitle>
          <DialogDescription className="text-[12px]">
            Hanya baca: GET /DiagnosticReport dan GET /Encounter. Tidak ada POST/PUT dari tombol ini.
          </DialogDescription>
        </DialogHeader>

        {memuat ? (
          <p className="flex items-center gap-2 rounded border border-border bg-muted/40 px-2.5 py-3 text-[12px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Membaca DiagnosticReport dan Encounter dari SATUSEHAT…
          </p>
        ) : null}

        {!memuat && data ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={data.lingkungan === "production" ? "purple" : "blue"}>
                {data.lingkungan_label}
              </StatusBadge>
              {data.order?.no_lab ? (
                <StatusBadge tone="gray">No. Lab {data.order.no_lab}</StatusBadge>
              ) : null}
              {data.status_label ? (
                <StatusBadge tone="gray">Status pengiriman {data.status_label}</StatusBadge>
              ) : null}
              <StatusBadge tone="gray">Dicek {formatTanggalWaktu(data.waktu_cek)}</StatusBadge>
            </div>

            <p
              className={`flex items-start gap-1.5 rounded border px-2.5 py-2 text-[12px] leading-snug ${
                data.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {data.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              {data.pesan}
            </p>

            {data.dr ? (
              <div className="rounded border border-border px-2.5 py-1.5">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  DiagnosticReport
                </p>
                <Baris label="ID">{data.dr.id}</Baris>
                <Baris label="Status FHIR">{data.dr.status || "—"}</Baris>
                <Baris label="Issued">
                  {data.dr.issued ? formatTanggalWaktu(data.dr.issued) : "—"}
                </Baris>
                <Baris label="Jumlah result">{data.dr.jumlah_result}</Baris>
                <Baris label="HTTP">{data.dr.http_status}</Baris>
              </div>
            ) : null}

            {data.encounter ? (
              <div className="rounded border border-border px-2.5 py-1.5">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Encounter
                </p>
                <Baris label="ID">{data.encounter.id}</Baris>
                <Baris label="Status FHIR">{data.encounter.status || "—"}</Baris>
                <Baris label="Mulai">
                  {data.encounter.mulai ? formatTanggalWaktu(data.encounter.mulai) : "—"}
                </Baris>
                <Baris label="Selesai">
                  {data.encounter.selesai ? formatTanggalWaktu(data.encounter.selesai) : "—"}
                </Baris>
                <Baris label="HTTP">{data.encounter.http_status}</Baris>
                {data.encounter.pesan ? (
                  <p className="py-1 text-[11px] text-red-700">{data.encounter.pesan}</p>
                ) : null}
              </div>
            ) : null}

            {data.dr ? (
              <div className="rounded border border-border px-2.5 py-2">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Perbandingan dengan Observation tersimpan
                </p>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  <StatusBadge tone="gray">{data.jumlah_observation} tersimpan</StatusBadge>
                  <StatusBadge tone="green">{data.dr.jumlah_result} tercantum di DR</StatusBadge>
                  <StatusBadge tone={data.belum_tercantum.length ? "red" : "green"}>
                    {data.belum_tercantum.length} belum tercantum
                  </StatusBadge>
                  {data.tidak_dikenal.length ? (
                    <StatusBadge tone="yellow">
                      {data.tidak_dikenal.length} tidak dikenal
                    </StatusBadge>
                  ) : null}
                </div>

                <p className="mb-1 text-[11px] text-muted-foreground">
                  Observation ID di result DiagnosticReport:
                </p>
                <DaftarId ids={data.dr.obs_ids} kosong="DiagnosticReport belum memuat result." />

                {data.belum_tercantum.length ? (
                  <>
                    <p className="mb-1 mt-2 text-[11px] text-muted-foreground">
                      Belum tercantum (perlu Perbarui DiagnosticReport):
                    </p>
                    <DaftarId ids={data.belum_tercantum} kosong="—" />
                  </>
                ) : null}

                {data.tidak_dikenal.length ? (
                  <>
                    <p className="mb-1 mt-2 text-[11px] text-muted-foreground">
                      Ada di SATUSEHAT tetapi tidak ada di catatan order ini:
                    </p>
                    <DaftarId ids={data.tidak_dikenal} kosong="—" />
                  </>
                ) : null}
              </div>
            ) : null}

            {!data.ok ? (
              <p className="flex items-start gap-1.5 rounded border border-border bg-muted/40 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Kegagalan cek tidak mengubah data. Periksa pesan di atas dan catatan pada SatusehatLog
                (aksi "cek").
              </p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={memuat} onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={memuat}
            onClick={onUlang}
          >
            {memuat ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            Cek ulang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}