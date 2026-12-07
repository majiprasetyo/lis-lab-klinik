import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { SignaturePad } from "@/components/signature/SignaturePad";
import { simpanData } from "@/lib/server-fns";
import { base44 } from "@/api/base44Client";

const HUBUNGAN = [
  "Pasien sendiri",
  "Suami/Istri",
  "Ayah/Ibu",
  "Anak",
  "Saudara",
  "Wali",
  "Lainnya",
];

const KOSONG = {
  jenis_tindakan: "Pengambilan darah vena",
  penjelasan_diberikan: "ya",
  nama_penandatangan: "",
  hubungan_dengan_pasien: "Pasien sendiri",
  saksi: "",
  tanda_tangan: "",
  waktu: "",
};

export function ConsentForm({ open, onOpenChange, order, consent, onSaved }) {
  const simpan = useServerFn(simpanData);
  const padRef = useRef(null);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      consent
        ? { ...KOSONG, ...consent }
        : { ...KOSONG, nama_penandatangan: order?.nama_pasien || "" }
    );
  }, [open, consent, order]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpanForm() {
    if (!form.nama_penandatangan.trim()) {
      toast.error("Nama penandatangan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      let fileUri = form.tanda_tangan || "";
      if (padRef.current?.adaIsi()) {
        const blob = await padRef.current.ambilBlob();
        if (blob) {
          const file = new File([blob], `ttd-${order.no_lab}.png`, { type: "image/png" });
          const up = await base44.integrations.Core.UploadPrivateFile({ file });
          fileUri = up.file_uri;
        }
      }
      if (!fileUri) {
        toast.error("Tanda tangan wajib diisi");
        return;
      }
      await simpan({
        data: {
          tabel: "Consent",
          aksi: consent ? "update" : "create",
          id: consent?.id,
          data: {
            order_id: order.id,
            no_lab: order.no_lab,
            jenis_tindakan: form.jenis_tindakan,
            penjelasan_diberikan: form.penjelasan_diberikan,
            nama_penandatangan: form.nama_penandatangan,
            hubungan_dengan_pasien: form.hubungan_dengan_pasien,
            tanda_tangan: fileUri,
            saksi: form.saksi,
            waktu: form.waktu || new Date().toISOString(),
          },
        },
      });
      toast.success("Formulir persetujuan tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan persetujuan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Persetujuan tindakan</SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <p className="rounded border border-border bg-muted px-2 py-1.5 text-[12px] text-muted-foreground">
            Order <b className="tnum">{order?.no_lab}</b> · {order?.nama_pasien}
          </p>

          <Field label="Jenis tindakan" required>
            <Input value={form.jenis_tindakan} onChange={(e) => set("jenis_tindakan", e.target.value)} />
          </Field>

          <div>
            <span className="mb-1 block text-[12px] font-semibold text-foreground">
              Penjelasan diberikan<span className="ml-0.5 text-red-600">*</span>
            </span>
            <div className="flex gap-4 pt-1">
              {[
                { v: "ya", l: "Ya, sudah dijelaskan" },
                { v: "tidak", l: "Belum" },
              ].map((o) => (
                <label key={o.v} className="flex items-center gap-1.5 text-[12px]">
                  <input
                    type="radio"
                    name="penjelasan"
                    checked={form.penjelasan_diberikan === o.v}
                    onChange={() => set("penjelasan_diberikan", o.v)}
                    className="accent-teal-600"
                  />
                  {o.l}
                </label>
              ))}
            </div>
          </div>

          <Field label="Nama penandatangan" required>
            <Input
              value={form.nama_penandatangan}
              onChange={(e) => set("nama_penandatangan", e.target.value)}
            />
          </Field>

          <Field label="Hubungan dengan pasien" required>
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={form.hubungan_dengan_pasien}
              onChange={(e) => set("hubungan_dengan_pasien", e.target.value)}
            >
              {HUBUNGAN.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Saksi">
            <Input value={form.saksi} onChange={(e) => set("saksi", e.target.value)} />
          </Field>

          <Field label="Tanda tangan" required>
            <SignaturePad ref={padRef} />
          </Field>
          {consent?.tanda_tangan ? (
            <p className="text-[11px] text-muted-foreground">
              Tanda tangan tersimpan. Gambar ulang bila ingin mengganti.
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" disabled={saving} onClick={simpanForm}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan persetujuan
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}