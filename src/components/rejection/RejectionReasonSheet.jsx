import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, num } from "@/components/common/Field";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { simpanData } from "@/lib/server-fns";

const KOSONG = { nama: "", keterangan: "", aktif: true, urutan: "" };

export function RejectionReasonSheet({ open, onOpenChange, data, onSaved }) {
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      data
        ? { ...KOSONG, ...data, urutan: data.urutan ?? "" }
        : KOSONG
    );
  }, [open, data]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpanForm() {
    if (!form.nama.trim()) {
      toast.error("Nama alasan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "RejectionReason",
          aksi: data ? "update" : "create",
          id: data?.id,
          data: {
            nama: form.nama.trim(),
            keterangan: form.keterangan,
            aktif: !!form.aktif,
            urutan: num(form.urutan),
          },
        },
      });
      toast.success(data ? "Alasan diperbarui" : "Alasan ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan alasan");
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      await simpan({ data: { tabel: "RejectionReason", aksi: "delete", id: data.id } });
      toast.success("Alasan ditandai terhapus");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus alasan");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {data ? "Ubah alasan penolakan" : "Tambah alasan penolakan"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Nama alasan" required>
            <Input value={form.nama} onChange={(e) => set("nama", e.target.value)} />
          </Field>
          <Field label="Keterangan">
            <Textarea
              rows={3}
              value={form.keterangan}
              onChange={(e) => set("keterangan", e.target.value)}
            />
          </Field>
          <Field label="Urutan tampil">
            <Input
              type="number"
              value={form.urutan}
              onChange={(e) => set("urutan", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-600"
              checked={!!form.aktif}
              onChange={(e) => set("aktif", e.target.checked)}
            />
            Aktif (dapat dipilih saat penolakan spesimen)
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border p-3">
          {data ? <KonfirmasiHapus onConfirm={hapus} judul="Tandai alasan terhapus?" /> : <span />}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={simpanForm} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}