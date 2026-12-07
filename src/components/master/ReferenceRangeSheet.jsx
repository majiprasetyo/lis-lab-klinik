import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, num } from "@/components/common/Field";
import { simpanData } from "@/lib/server-fns";

const KOSONG = {
  jenis_kelamin: "semua",
  umur_min_hari: "",
  umur_max_hari: "",
  nilai_bawah: "",
  nilai_atas: "",
  teks_rujukan: "",
  satuan: "",
  sumber: "",
  dasar_perubahan: "",
};

export function ReferenceRangeSheet({ open, onOpenChange, test, nilai, onSaved }) {
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      nilai
        ? {
            ...KOSONG,
            ...nilai,
            umur_min_hari: nilai.umur_min_hari ?? "",
            umur_max_hari: nilai.umur_max_hari ?? "",
            nilai_bawah: nilai.nilai_bawah ?? "",
            nilai_atas: nilai.nilai_atas ?? "",
            dasar_perubahan: nilai.dasar_perubahan || "",
          }
        : { ...KOSONG, satuan: test?.satuan || "", dasar_perubahan: "" }
    );
  }, [open, nilai, test]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpanForm() {
    if (!form.dasar_perubahan.trim()) {
      toast.error("Dasar perubahan (nomor SK) wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "ReferenceRange",
          aksi: nilai ? "update" : "create",
          id: nilai?.id,
          dasar_perubahan: form.dasar_perubahan.trim(),
          data: {
            test_kode: test.kode,
            test_nama: test.nama,
            jenis_kelamin: form.jenis_kelamin || "semua",
            umur_min_hari: num(form.umur_min_hari),
            umur_max_hari: num(form.umur_max_hari),
            nilai_bawah: num(form.nilai_bawah),
            nilai_atas: num(form.nilai_atas),
            teks_rujukan: form.teks_rujukan,
            satuan: form.satuan,
            sumber: form.sumber,
          },
        },
      });
      toast.success(nilai ? "Nilai rujukan diperbarui" : "Nilai rujukan ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan nilai rujukan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {nilai ? "Ubah nilai rujukan" : "Tambah nilai rujukan"}
          </SheetTitle>
          <p className="text-[12px] text-muted-foreground">
            {test?.kode} · {test?.nama}
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jenis kelamin">
              <Select
                value={form.jenis_kelamin}
                onChange={(e) => set("jenis_kelamin", e.target.value)}
              >
                <option value="semua">Semua</option>
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </Select>
            </Field>
            <Field label="Satuan">
              <Input value={form.satuan} onChange={(e) => set("satuan", e.target.value)} />
            </Field>
            <Field label="Umur min (hari)" hint="Kosongkan bila tanpa batas bawah.">
              <Input
                type="number"
                value={form.umur_min_hari}
                onChange={(e) => set("umur_min_hari", e.target.value)}
              />
            </Field>
            <Field label="Umur maks (hari)" hint="Kosongkan bila tanpa batas atas.">
              <Input
                type="number"
                value={form.umur_max_hari}
                onChange={(e) => set("umur_max_hari", e.target.value)}
              />
            </Field>
            <Field label="Nilai bawah">
              <Input
                type="number"
                step="any"
                value={form.nilai_bawah}
                onChange={(e) => set("nilai_bawah", e.target.value)}
              />
            </Field>
            <Field label="Nilai atas">
              <Input
                type="number"
                step="any"
                value={form.nilai_atas}
                onChange={(e) => set("nilai_atas", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Teks rujukan"
            hint='Tulis "(belum ditetapkan)" bila rujukan belum tersedia dari SK.'
          >
            <Textarea
              rows={2}
              value={form.teks_rujukan}
              onChange={(e) => set("teks_rujukan", e.target.value)}
            />
          </Field>

          <Field label="Sumber">
            <Input value={form.sumber} onChange={(e) => set("sumber", e.target.value)} />
          </Field>

          <Field
            label="Dasar perubahan (nomor SK)"
            required
            hint="Wajib diisi setiap perubahan nilai rujukan; tercatat di log audit."
          >
            <Input
              value={form.dasar_perubahan}
              onChange={(e) => set("dasar_perubahan", e.target.value)}
              placeholder="400.7.1/389-Dinkes/X/2023"
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={simpanForm} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}