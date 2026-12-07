import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DiagnosisIcdFields } from "@/components/order/DiagnosisIcdFields";
import { simpanData } from "@/lib/server-fns";

function awal(order) {
  return {
    diagnosis_icd10_kode: order?.diagnosis_icd10_kode || "",
    diagnosis_icd10_display: order?.diagnosis_icd10_display || "",
    diagnosis_disetujui_oleh: order?.diagnosis_disetujui_oleh || "",
  };
}

/** Diagnosis ICD-10 order (dipakai SATUSEHAT sebagai Condition + Encounter.diagnosis). */
export function DiagnosisIcdBar({ order, boleh, onSaved }) {
  const simpan = useServerFn(simpanData);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(awal(order));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(awal(order));
  }, [open, order]);

  const lengkap =
    String(form.diagnosis_icd10_kode).trim() && String(form.diagnosis_icd10_display).trim();

  function ubah(kunci, nilai) {
    setForm((f) => ({ ...f, [kunci]: nilai }));
  }

  async function simpanDiagnosis() {
    if (!lengkap) {
      toast.error("Kode dan nama diagnosis ICD-10 wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "Order",
          aksi: "update",
          id: order.id,
          data: form,
          dasar_perubahan: "Penetapan diagnosis ICD-10",
        },
      });
      toast.success("Diagnosis ICD-10 disimpan");
      setOpen(false);
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan diagnosis ICD-10");
    } finally {
      setSaving(false);
    }
  }

  const kode = order.diagnosis_icd10_kode;
  const nama = order.diagnosis_icd10_display;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-border bg-card px-3 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Diagnosis ICD-10
      </span>
      {kode ? (
        <span className="text-[12px] font-semibold text-foreground">
          <span className="tnum">{kode}</span>
          {nama ? ` — ${nama}` : ""}
        </span>
      ) : (
        <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
          Belum diisi — wajib untuk SATUSEHAT
        </span>
      )}
      {order.diagnosis_disetujui_oleh ? (
        <span className="text-[11px] text-muted-foreground">
          Disetujui: {order.diagnosis_disetujui_oleh}
        </span>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className="h-7 gap-1.5 text-[11px]"
        disabled={!boleh}
        onClick={() => setOpen(true)}
      >
        <Pencil className="h-3 w-3" />
        Ubah diagnosis
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Diagnosis ICD-10</DialogTitle>
            <DialogDescription>
              Dikirim ke SATUSEHAT sebagai Condition dan Encounter.diagnosis.
            </DialogDescription>
          </DialogHeader>
          <DiagnosisIcdFields nilai={form} onUbah={ubah} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button onClick={simpanDiagnosis} disabled={saving || !lengkap}>
              {saving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}