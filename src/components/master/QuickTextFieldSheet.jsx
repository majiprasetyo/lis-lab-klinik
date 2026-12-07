import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, num } from "@/components/common/Field";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { MODUL_QUICKTEXT } from "@/lib/quicktext";
import { simpanData } from "@/lib/server-fns";

const KOSONG = {
  kunci: "",
  label: "",
  modul: "pendaftaran",
  mode: "ganti",
  keterangan: "",
  urutan: "",
  aktif: true,
};

/** Tambah / ubah daftar field yang punya chip teks cepat. */
export default function QuickTextFieldSheet({
  open,
  onOpenChange,
  data,
  kunciTerpakai = [],
  onSaved,
}) {
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(data ? { ...KOSONG, ...data, urutan: data.urutan ?? "" } : KOSONG);
  }, [open, data]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpanForm() {
    const kunci = form.kunci.trim();
    if (!kunci || !form.label.trim()) {
      toast.error("Kunci dan label field wajib diisi");
      return;
    }
    const bentrok = kunciTerpakai.some(
      (k) => k.kunci === kunci && k.id !== data?.id
    );
    if (bentrok) {
      toast.error("Kunci field sudah dipakai — gunakan kunci lain");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "QuickTextField",
          aksi: data ? "update" : "create",
          id: data?.id,
          data: {
            kunci,
            label: form.label.trim(),
            modul: form.modul,
            mode: form.mode,
            keterangan: String(form.keterangan || "").trim(),
            urutan: num(form.urutan),
            aktif: !!form.aktif,
          },
        },
      });
      toast.success(data ? "Field diperbarui" : "Field ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan field");
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      await simpan({ data: { tabel: "QuickTextField", aksi: "delete", id: data.id } });
      toast.success("Field ditandai terhapus");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus field");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {data ? "Ubah field teks cepat" : "Tambah field teks cepat"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <Field
            label="Kunci field"
            required
            hint='Unik, mengikuti pola "modul.nama_field" — mis. order.asal_ruang'
          >
            <Input
              value={form.kunci}
              onChange={(e) => set("kunci", e.target.value)}
              placeholder="order.asal_ruang"
            />
          </Field>
          <Field label="Label tampil" required>
            <Input
              value={form.label}
              onChange={(e) => set("label", e.target.value)}
              placeholder="Asal ruang / instansi"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Modul / halaman" required>
              <Select value={form.modul} onChange={(e) => set("modul", e.target.value)}>
                {MODUL_QUICKTEXT.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mode chip" required>
              <Select value={form.mode} onChange={(e) => set("mode", e.target.value)}>
                <option value="ganti">Ganti isi</option>
                <option value="tambah">Tambah ke isi</option>
              </Select>
            </Field>
          </div>
          <Field label="Keterangan" hint="Catatan internal untuk petugas mutu/admin">
            <Input
              value={form.keterangan}
              onChange={(e) => set("keterangan", e.target.value)}
            />
          </Field>
          <Field label="Urutan tampil" hint="Angka kecil tampil lebih dahulu">
            <Input
              type="number"
              value={form.urutan}
              onChange={(e) => set("urutan", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
            <input
              type="checkbox"
              checked={!!form.aktif}
              onChange={(e) => set("aktif", e.target.checked)}
              className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
            />
            Aktif
          </label>
          <p className="rounded border border-dashed border-border bg-muted/40 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
            Field baru hanya berfungsi bila isian dengan kunci ini sudah memakai komponen teks
            cepat pada formulirnya.
          </p>
        </div>

        <div className="flex items-center gap-2 border-t border-border px-4 py-3">
          <Button onClick={simpanForm} disabled={saving} className="gap-1.5">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          {data ? (
            <KonfirmasiHapus
              judul="Tandai field terhapus?"
              deskripsi={`Field "${data.label}" tidak lagi dipakai formulir. Chip-nya tetap tersimpan.`}
              onConfirm={hapus}
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}