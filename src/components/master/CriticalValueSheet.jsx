import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, num } from "@/components/common/Field";
import { simpanData } from "@/lib/server-fns";

const KOSONG = {
  umur_min_hari: "",
  umur_max_hari: "",
  kritis_bawah: "",
  op_bawah: "<",
  kritis_atas: "",
  op_atas: ">",
  nilai_kualitatif: "",
  satuan: "",
  sumber: "",
  dasar_perubahan: "",
};

export function CriticalValueSheet({ open, onOpenChange, test, nilai, onSaved }) {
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
            kritis_bawah: nilai.kritis_bawah ?? "",
            kritis_atas: nilai.kritis_atas ?? "",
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
          tabel: "CriticalValue",
          aksi: nilai ? "update" : "create",
          id: nilai?.id,
          dasar_perubahan: form.dasar_perubahan.trim(),
          data: {
            test_kode: test.kode,
            test_nama: test.nama,
            umur_min_hari: num(form.umur_min_hari),
            umur_max_hari: num(form.umur_max_hari),
            kritis_bawah: num(form.kritis_bawah),
            op_bawah: form.op_bawah || "<",
            kritis_atas: num(form.kritis_atas),
            op_atas: form.op_atas || ">",
            nilai_kualitatif: form.nilai_kualitatif,
            satuan: form.satuan,
            sumber: form.sumber,
          },
        },
      });
      toast.success(nilai ? "Nilai kritis diperbarui" : "Nilai kritis ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan nilai kritis");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {nilai ? "Ubah nilai kritis" : "Tambah nilai kritis"}
          </SheetTitle>
          <p className="text-[12px] text-muted-foreground">
            {test?.kode} · {test?.nama}
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Umur min (hari)">
              <Input
                type="number"
                value={form.umur_min_hari}
                onChange={(e) => set("umur_min_hari", e.target.value)}
              />
            </Field>
            <Field label="Umur maks (hari)">
              <Input
                type="number"
                value={form.umur_max_hari}
                onChange={(e) => set("umur_max_hari", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-[80px_1fr_72px] gap-2">
            <Field label="Operator">
              <Select value={form.op_bawah} onChange={(e) => set("op_bawah", e.target.value)}>
                <option value="<">&lt;</option>
                <option value="<=">&le;</option>
              </Select>
            </Field>
            <Field label="Nilai kritis bawah">
              <Input
                type="number"
                step="any"
                value={form.kritis_bawah}
                onChange={(e) => set("kritis_bawah", e.target.value)}
              />
            </Field>
            <Field label="Satuan">
              <Input value={form.satuan} onChange={(e) => set("satuan", e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-[80px_1fr] gap-2">
            <Field label="Operator">
              <Select value={form.op_atas} onChange={(e) => set("op_atas", e.target.value)}>
                <option value=">">&gt;</option>
                <option value=">=">&ge;</option>
              </Select>
            </Field>
            <Field label="Nilai kritis atas">
              <Input
                type="number"
                step="any"
                value={form.kritis_atas}
                onChange={(e) => set("kritis_atas", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Nilai kualitatif kritis" hint="Untuk pemeriksaan kualitatif, mis. positif.">
            <Input
              value={form.nilai_kualitatif}
              onChange={(e) => set("nilai_kualitatif", e.target.value)}
            />
          </Field>

          <Field label="Sumber">
            <Input value={form.sumber} onChange={(e) => set("sumber", e.target.value)} />
          </Field>

          <Field
            label="Dasar perubahan (nomor SK)"
            required
            hint="Wajib diisi setiap perubahan nilai kritis; tercatat di log audit."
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