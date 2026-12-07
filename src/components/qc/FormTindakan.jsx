import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { selesaikanTindakanFn, simpanTindakanFn } from "@/lib/server-fns";
import { SUMBER_TINDAKAN } from "@/lib/qc";
import { hariIniJakarta, formatTanggal } from "@/lib/format";

const KOSONG = {
  sumber: "qc",
  sumber_id: "",
  tanggal: "",
  masalah: "",
  analisis_penyebab: "",
  tindakan: "",
  hasil_verifikasi: "",
  disetujui_oleh: "",
};

export function FormTindakan({ open, onOpenChange, tindakan, awal, onSaved, boleh = true }) {
  const simpan = useServerFn(simpanTindakanFn);
  const selesaikan = useServerFn(selesaikanTindakanFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [menutup, setMenutup] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      tindakan
        ? { ...KOSONG, ...tindakan, tanggal: tindakan.tanggal || "" }
        : { ...KOSONG, ...(awal || {}), tanggal: awal?.tanggal || hariIniJakarta() }
    );
  }, [open, tindakan, awal]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.masalah.trim() || !form.tindakan.trim()) {
      toast.error("Masalah dan tindakan perbaikan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          sumber: form.sumber,
          sumber_id: form.sumber_id || "",
          tanggal: form.tanggal || hariIniJakarta(),
          masalah: form.masalah.trim(),
          analisis_penyebab: form.analisis_penyebab.trim(),
          tindakan: form.tindakan.trim(),
          hasil_verifikasi: form.hasil_verifikasi.trim(),
          disetujui_oleh: form.disetujui_oleh.trim(),
        },
      });
      toast.success("Tindakan perbaikan dicatat (terbuka)");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan tindakan perbaikan");
    } finally {
      setSaving(false);
    }
  }

  async function tandaiSelesai() {
    setMenutup(true);
    try {
      await selesaikan({
        data: {
          id: tindakan.id,
          hasil_verifikasi: form.hasil_verifikasi.trim(),
          disetujui_oleh: form.disetujui_oleh.trim(),
        },
      });
      toast.success("Tindakan perbaikan dinyatakan selesai");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyelesaikan tindakan");
    } finally {
      setMenutup(false);
    }
  }

  const terbuka = tindakan?.status === "terbuka";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {tindakan ? "Tindakan perbaikan" : "Tambah tindakan perbaikan"}
          </SheetTitle>
          {tindakan ? (
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <StatusBadge tone={terbuka ? "red" : "green"}>
                {terbuka ? "Terbuka" : "Selesai"}
              </StatusBadge>
              {formatTanggal(tindakan.tanggal)} · {tindakan.petugas_email}
            </p>
          ) : null}
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sumber" required>
              <Select
                value={form.sumber}
                disabled={!!tindakan}
                onChange={(e) => set("sumber", e.target.value)}
              >
                {SUMBER_TINDAKAN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tanggal" required>
              <Input
                type="date"
                value={form.tanggal}
                disabled={!!tindakan}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Masalah" required>
            <QuickTextTextarea
              kunci="tindakan.masalah"
              rows={2}
              maxLength={600}
              value={form.masalah}
              onChange={(v) => set("masalah", v)}
              placeholder="Contoh: QC kreatinin level 2 ditolak (1-3s)"
            />
          </Field>

          <Field label="Analisis penyebab">
            <Textarea
              rows={3}
              maxLength={800}
              value={form.analisis_penyebab}
              onChange={(e) => set("analisis_penyebab", e.target.value)}
            />
          </Field>

          <Field label="Tindakan perbaikan" required>
            <QuickTextTextarea
              kunci="tindakan.tindakan"
              rows={3}
              maxLength={800}
              value={form.tindakan}
              onChange={(v) => set("tindakan", v)}
            />
          </Field>

          <Field
            label="Hasil verifikasi"
            hint="Mis. QC ulang diterima pada level 1 dan 2"
          >
            <Textarea
              rows={2}
              maxLength={600}
              value={form.hasil_verifikasi}
              onChange={(e) => set("hasil_verifikasi", e.target.value)}
            />
          </Field>

          <Field label="Disetujui oleh">
            <Input
              value={form.disetujui_oleh}
              maxLength={160}
              onChange={(e) => set("disetujui_oleh", e.target.value)}
              placeholder="Nama penanggung jawab mutu"
            />
          </Field>

          {terbuka ? (
            <p className="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[11px] leading-snug text-yellow-800">
              Tindakan hanya dapat ditutup setelah ada QC ulang yang diterima (untuk sumber QC)
              atau setelah verifikasi tindakan terbukti efektif.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border p-3">
          {!boleh ? (
            <p className="mr-auto self-center text-[11px] text-muted-foreground">
              Hanya analis dan petugas mutu yang dapat mengubah tindakan.
            </p>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          {!boleh ? null : tindakan ? (
            terbuka ? (
              <Button size="sm" className="gap-1.5" disabled={menutup} onClick={tandaiSelesai}>
                {menutup ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Tandai selesai
              </Button>
            ) : null
          ) : (
            <Button size="sm" onClick={kirim} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}