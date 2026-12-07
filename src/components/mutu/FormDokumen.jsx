import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { BerkasField } from "@/components/staff/BerkasField";
import { simpanDokumenFn } from "@/lib/server-fns";
import { JENIS_DOKUMEN, STATUS_DOKUMEN } from "@/lib/mutu";

const KOSONG = {
  jenis: "spo",
  judul: "",
  nomor_dokumen: "",
  revisi_ke: "00",
  tanggal_terbit: "",
  tanggal_berlaku: "",
  tanggal_review_berikut: "",
  disahkan_oleh: "",
  unit: "",
  berkas: "",
  berkas_nama: "",
  status: "draf",
  dokumen_pengganti: "",
};

export function FormDokumen({ open, onOpenChange, dokumen, onSaved }) {
  const simpan = useServerFn(simpanDokumenFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      dokumen
        ? {
            ...KOSONG,
            ...dokumen,
            tanggal_terbit: dokumen.tanggal_terbit || "",
            tanggal_berlaku: dokumen.tanggal_berlaku || "",
            tanggal_review_berikut: dokumen.tanggal_review_berikut || "",
          }
        : KOSONG
    );
  }, [open, dokumen]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.judul.trim() || !form.nomor_dokumen.trim()) {
      toast.error("Judul dan nomor dokumen wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: dokumen?.id,
          jenis: form.jenis,
          judul: form.judul.trim(),
          nomor_dokumen: form.nomor_dokumen.trim(),
          revisi_ke: form.revisi_ke.trim(),
          tanggal_terbit: form.tanggal_terbit || null,
          tanggal_berlaku: form.tanggal_berlaku || null,
          tanggal_review_berikut: form.tanggal_review_berikut || null,
          disahkan_oleh: form.disahkan_oleh.trim(),
          unit: form.unit.trim(),
          berkas: form.berkas || "",
          berkas_nama: form.berkas_nama || "",
          status: form.status,
          dokumen_pengganti: form.dokumen_pengganti.trim(),
        },
      });
      toast.success("Dokumen tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan dokumen");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[520px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {dokumen ? "Ubah dokumen" : "Tambah dokumen terkendali"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jenis" required>
              <Select value={form.jenis} onChange={(e) => set("jenis", e.target.value)}>
                {JENIS_DOKUMEN.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" required>
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_DOKUMEN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Judul" required>
            <Input
              maxLength={200}
              value={form.judul}
              onChange={(e) => set("judul", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Nomor dokumen" required>
              <Input
                maxLength={80}
                value={form.nomor_dokumen}
                onChange={(e) => set("nomor_dokumen", e.target.value)}
                placeholder="SPO/LAB/01"
              />
            </Field>
            <Field label="Revisi ke">
              <Input
                maxLength={20}
                value={form.revisi_ke}
                onChange={(e) => set("revisi_ke", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Terbit">
              <Input
                type="date"
                value={form.tanggal_terbit}
                onChange={(e) => set("tanggal_terbit", e.target.value)}
              />
            </Field>
            <Field label="Berlaku">
              <Input
                type="date"
                value={form.tanggal_berlaku}
                onChange={(e) => set("tanggal_berlaku", e.target.value)}
              />
            </Field>
            <Field label="Review berikut">
              <Input
                type="date"
                value={form.tanggal_review_berikut}
                onChange={(e) => set("tanggal_review_berikut", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Disahkan oleh">
              <Input
                maxLength={160}
                value={form.disahkan_oleh}
                onChange={(e) => set("disahkan_oleh", e.target.value)}
              />
            </Field>
            <Field label="Unit">
              <Input
                maxLength={160}
                value={form.unit}
                onChange={(e) => set("unit", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Diganti oleh dokumen">
            <Input
              maxLength={160}
              value={form.dokumen_pengganti}
              onChange={(e) => set("dokumen_pengganti", e.target.value)}
              placeholder="Nomor dokumen pengganti (bila dicabut)"
            />
          </Field>

          <BerkasField
            label="Berkas dokumen (PDF)"
            value={form.berkas}
            nama={form.berkas_nama}
            accept="application/pdf"
            hint="Berkas tersimpan privat dan hanya dapat dibuka lewat aplikasi"
            onChange={({ berkas, nama }) => {
              set("berkas", berkas);
              set("berkas_nama", nama);
            }}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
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