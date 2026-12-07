import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { perbaruiInsidenFn } from "@/lib/server-fns";
import { JENIS_INSIDEN, STATUS_INSIDEN, WARNA_GRADING, labelDari } from "@/lib/mutu";
import { formatTanggal } from "@/lib/format";
import { cn } from "@/lib/utils";

const KOSONG = {
  status: "investigasi",
  hasil_investigasi: "",
  rencana_perbaikan: "",
  tanggal_selesai: "",
  petugas_email: "",
};

function Baris({ label, nilai }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="whitespace-pre-line text-[12px] text-foreground">{nilai || "—"}</p>
    </div>
  );
}

/** Investigasi & penyelesaian laporan insiden. */
export function DialogInvestigasi({ open, onOpenChange, insiden, onSaved }) {
  const simpan = useServerFn(perbaruiInsidenFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !insiden) return;
    setForm({
      status: insiden.status === "dilaporkan" ? "investigasi" : insiden.status || "investigasi",
      hasil_investigasi: insiden.hasil_investigasi || "",
      rencana_perbaikan: insiden.rencana_perbaikan || "",
      tanggal_selesai: insiden.tanggal_selesai || "",
      petugas_email: insiden.petugas_email || "",
    });
  }, [open, insiden]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    setSaving(true);
    try {
      await simpan({
        data: {
          id: insiden.id,
          status: form.status,
          hasil_investigasi: form.hasil_investigasi.trim(),
          rencana_perbaikan: form.rencana_perbaikan.trim(),
          tanggal_selesai: form.tanggal_selesai || null,
          petugas_email: form.petugas_email.trim(),
        },
      });
      toast.success("Laporan insiden diperbarui");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal memperbarui laporan");
    } finally {
      setSaving(false);
    }
  }

  if (!insiden) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[520px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Investigasi insiden</SheetTitle>
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span
              className={cn(
                "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                WARNA_GRADING[insiden.grading_risiko] || WARNA_GRADING.biru
              )}
            >
              {insiden.grading_risiko || "—"} · skor {insiden.skor ?? "—"}
            </span>
            {formatTanggal(insiden.tanggal_kejadian)}
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid gap-2 rounded border border-border bg-muted/30 p-2.5">
            <Baris label="Jenis" nilai={labelDari(JENIS_INSIDEN, insiden.jenis)} />
            <Baris label="Lokasi" nilai={insiden.lokasi} />
            <Baris label="Kronologi" nilai={insiden.kronologi} />
            <Baris label="Tindakan segera" nilai={insiden.tindakan_segera} />
            <Baris label="Akibat" nilai={insiden.akibat} />
            <Baris
              label="Pelapor"
              nilai={insiden.anonim ? "Anonim" : insiden.pelapor_email || "—"}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Status" required>
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_INSIDEN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tanggal selesai">
              <Input
                type="date"
                value={form.tanggal_selesai}
                onChange={(e) => set("tanggal_selesai", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Hasil investigasi"
            required={form.status === "selesai"}
            hint="Analisis akar masalah sederhana (mis. 5 why / fishbone)"
          >
            <Textarea
              rows={4}
              maxLength={2000}
              value={form.hasil_investigasi}
              onChange={(e) => set("hasil_investigasi", e.target.value)}
            />
          </Field>

          <Field label="Rencana perbaikan">
            <Textarea
              rows={3}
              maxLength={2000}
              value={form.rencana_perbaikan}
              onChange={(e) => set("rencana_perbaikan", e.target.value)}
            />
          </Field>

          <Field label="Petugas penanggung jawab">
            <Input
              maxLength={160}
              value={form.petugas_email}
              onChange={(e) => set("petugas_email", e.target.value)}
              placeholder="Nama/email penanggung jawab"
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button size="sm" onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}