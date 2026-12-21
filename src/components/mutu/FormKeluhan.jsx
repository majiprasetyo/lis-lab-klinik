import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { simpanKeluhanFn } from "@/lib/server-fns";
import { SALURAN_KELUHAN, STATUS_KELUHAN, SUMBER_KELUHAN } from "@/lib/mutu";
import { hariIniJakarta } from "@/lib/format";

const KOSONG = {
  tanggal: "",
  sumber: "pasien",
  saluran: "langsung",
  isi_keluhan: "",
  kategori: "",
  ditangani_oleh: "",
  tindak_lanjut: "",
  tanggal_selesai: "",
  status: "baru",
  corrective_action_id: "",
};

export function FormKeluhan({ open, onOpenChange, keluhan, tindakan = [], onSaved }) {
  const simpan = useServerFn(simpanKeluhanFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      keluhan
        ? {
            ...KOSONG,
            ...keluhan,
            tanggal: keluhan.tanggal || "",
            tanggal_selesai: keluhan.tanggal_selesai || "",
            corrective_action_id: keluhan.corrective_action_id || "",
          }
        : { ...KOSONG, tanggal: hariIniJakarta() }
    );
  }, [open, keluhan]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.isi_keluhan.trim()) {
      toast.error("Isi keluhan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: keluhan?.id,
          tanggal: form.tanggal || hariIniJakarta(),
          sumber: form.sumber,
          saluran: form.saluran,
          isi_keluhan: form.isi_keluhan.trim(),
          kategori: form.kategori.trim(),
          ditangani_oleh: form.ditangani_oleh.trim(),
          tindak_lanjut: form.tindak_lanjut.trim(),
          tanggal_selesai: form.tanggal_selesai || null,
          status: form.status,
          corrective_action_id: form.corrective_action_id || "",
        },
      });
      toast.success("Keluhan tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan keluhan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[500px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {keluhan ? "Ubah keluhan" : "Catat keluhan"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal" required>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
            <Field label="Sumber" required>
              <Select value={form.sumber} onChange={(e) => set("sumber", e.target.value)}>
                {SUMBER_KELUHAN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Saluran" required>
              <Select value={form.saluran} onChange={(e) => set("saluran", e.target.value)}>
                {SALURAN_KELUHAN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kategori">
              <Input
                maxLength={160}
                value={form.kategori}
                onChange={(e) => set("kategori", e.target.value)}
                placeholder="Contoh: waktu tunggu"
              />
            </Field>
          </div>

          <Field label="Isi keluhan" required>
            <QuickTextTextarea
              kunci="keluhan.isi_keluhan"
              rows={3}
              maxLength={2000}
              value={form.isi_keluhan}
              onChange={(v) => set("isi_keluhan", v)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Ditangani oleh">
              <Input
                maxLength={160}
                value={form.ditangani_oleh}
                onChange={(e) => set("ditangani_oleh", e.target.value)}
              />
            </Field>
            <Field label="Status" required>
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_KELUHAN.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Tindak lanjut" hint="Wajib bila status selesai">
            <QuickTextTextarea
              kunci="keluhan.tindak_lanjut"
              rows={3}
              maxLength={2000}
              value={form.tindak_lanjut}
              onChange={(v) => set("tindak_lanjut", v)}
            />
          </Field>

          <Field label="Tanggal selesai">
            <Input
              type="date"
              value={form.tanggal_selesai}
              onChange={(e) => set("tanggal_selesai", e.target.value)}
            />
          </Field>

          <Field
            label="Kaitkan ke tindakan perbaikan"
            hint="Pilih tindakan perbaikan yang sudah ada di modul Pemantapan Mutu"
          >
            <Select
              value={form.corrective_action_id}
              onChange={(e) => set("corrective_action_id", e.target.value)}
            >
              <option value="">— Tidak dikaitkan —</option>
              {tindakan.map((t) => (
                <option key={t.id} value={t.id}>
                  {`${t.tanggal || ""} · ${t.masalah || "Tindakan perbaikan"}`.trim()}
                </option>
              ))}
            </Select>
          </Field>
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