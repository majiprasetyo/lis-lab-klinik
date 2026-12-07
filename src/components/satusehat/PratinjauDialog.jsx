import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Check, Copy, Loader2, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { AksiPengiriman } from "@/components/satusehat/AksiPengiriman";
import { cariIhsFn, pratinjauSatusehatFn } from "@/lib/server-fns";

function BarisIdentitas({ label, nama, ihs, onCari, busy }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-1 last:border-0">
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate text-[12px] font-semibold">{nama || "—"}</p>
      </div>
      <div className="flex items-center gap-1.5">
        {ihs ? (
          <StatusBadge tone="green">
            <Check className="mr-1 h-3 w-3" />
            IHS {ihs}
          </StatusBadge>
        ) : (
          <StatusBadge tone="red">Belum ada IHS</StatusBadge>
        )}
        {onCari && !ihs ? (
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-[11px]"
            disabled={busy}
            onClick={onCari}
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
            Cari IHS
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Pratinjau FHIR R4 dan pusat pengiriman satu order. */
export function PratinjauDialog({ open, onOpenChange, orderId, onSent }) {
  const muat = useServerFn(pratinjauSatusehatFn);
  const cariFn = useServerFn(cariIhsFn);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cariBusy, setCariBusy] = useState("");

  const jalankan = useCallback(async () => {
    setBusy(true);
    try {
      setData(await muat({ data: { order_id: orderId } }));
    } catch (err) {
      toast.error(err?.message || "Gagal menyusun pratinjau SATUSEHAT");
      setData(null);
    } finally {
      setBusy(false);
    }
  }, [muat, orderId]);

  useEffect(() => {
    if (!open || !orderId) return;
    setData(null);
    jalankan();
  }, [open, orderId, jalankan]);

  async function cari(jenis, recordId, kunci) {
    setCariBusy(kunci);
    try {
      const hasil = await cariFn({ data: { jenis, record_id: recordId } });
      if (hasil.ditemukan) {
        toast.success(`ID IHS ditemukan: ${hasil.ihs_id}`);
        await jalankan();
      } else {
        toast.error(hasil.pesan || "ID IHS tidak ditemukan");
      }
    } catch (err) {
      toast.error(err?.message || "Pencarian ID IHS gagal");
    } finally {
      setCariBusy("");
    }
  }

  async function salin() {
    try {
      const isi = (data?.resources || []).map((r) => r.resource);
      await navigator.clipboard.writeText(JSON.stringify(isi, null, 2));
      toast.success("JSON FHIR disalin");
    } catch {
      toast.error("Gagal menyalin JSON");
    }
  }

  const kurang = data?.kekurangan || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-[15px]">
            SATUSEHAT{" "}
            {data ? <span className="tnum font-normal">· {data.order.no_lab}</span> : null}
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            Pratinjau FHIR R4 disusun di server tanpa mengirim data. Lingkungan aktif:{" "}
            {data ? data.lingkungan_label : "—"}.
          </DialogDescription>
        </DialogHeader>

        {busy && !data ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyusun pratinjau FHIR…
          </p>
        ) : null}

        {data ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={data.lingkungan === "production" ? "purple" : "blue"}>
                {data.lingkungan_label}
              </StatusBadge>
              <StatusBadge tone="gray">Condition {data.ringkasan.condition}</StatusBadge>
              <StatusBadge tone="gray">Encounter {data.ringkasan.encounter}</StatusBadge>
              <StatusBadge tone="gray">ServiceRequest {data.ringkasan.service_request}</StatusBadge>
              <StatusBadge tone="gray">Specimen {data.ringkasan.specimen}</StatusBadge>
              <StatusBadge tone="gray">Observation {data.ringkasan.observation}</StatusBadge>
              <StatusBadge tone="gray">
                DiagnosticReport {data.ringkasan.diagnostic_report}
              </StatusBadge>
              {data.location_id ? (
                <StatusBadge tone="gray">Location {data.location_id}</StatusBadge>
              ) : null}
            </div>

            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Identitas SATUSEHAT
              </p>
              <BarisIdentitas
                label="Pasien"
                nama={data.pasien?.nama || data.order.nama_pasien}
                ihs={data.pasien?.ihs}
                busy={cariBusy === "pasien"}
                onCari={data.patient_id ? () => cari("patient", data.patient_id, "pasien") : null}
              />
              <BarisIdentitas
                label="Dokter penanggung jawab"
                nama={data.dokter_pj?.nama || "Belum dipilih"}
                ihs={data.dokter_pj?.ihs_practitioner_id}
                busy={cariBusy === "dokter_pj"}
                onCari={
                  data.dokter_pj?.staff_id
                    ? () => cari("practitioner", data.dokter_pj.staff_id, "dokter_pj")
                    : null
                }
              />
              {data.praktisi.map((p) => (
                <BarisIdentitas
                  key={p.email}
                  label={p.peran}
                  nama={p.nama || p.email}
                  ihs={p.ihs_practitioner_id}
                  busy={cariBusy === p.email}
                  onCari={p.staff_id ? () => cari("practitioner", p.staff_id, p.email) : null}
                />
              ))}
            </div>

            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Kekurangan sebelum dapat dikirim
              </p>
              {kurang.length ? (
                <ul className="space-y-1 rounded border border-red-200 bg-red-50 px-2.5 py-2">
                  {kurang.map((k) => (
                    <li key={k.kode} className="flex items-start gap-1.5 text-[12px] text-red-700">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {k.pesan}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[12px] text-emerald-700">
                  Semua data wajib sudah lengkap.
                </p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  JSON FHIR yang dikirim (per resource)
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 text-[11px]"
                  onClick={salin}
                >
                  <Copy className="h-3 w-3" />
                  Salin semua
                </Button>
              </div>
              <div className="space-y-2">
                {(data.resources || []).map((r) => (
                  <div key={r.kunci}>
                    <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-semibold text-foreground">{r.tipe}</p>
                      <span className="font-mono text-[10.5px] text-muted-foreground">
                        {r.method} /{r.tipe}
                      </span>
                      <StatusBadge tone={r.sudah_ada ? "gray" : "green"}>
                        {r.sudah_ada ? "sudah terkirim" : "akan dikirim"}
                      </StatusBadge>
                    </div>
                    <pre className="max-h-48 overflow-auto rounded border border-border bg-slate-950 p-2.5 text-[11px] leading-relaxed text-slate-100">
                      {JSON.stringify(r.resource, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </div>

            <AksiPengiriman data={data} onChanged={jalankan} onSelesai={onSent} />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}