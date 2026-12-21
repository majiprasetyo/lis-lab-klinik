import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, num } from "@/components/common/Field";
import { simpanReagenFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";

export const JENIS_BAHAN = [
  { value: "reagen", label: "Reagen" },
  { value: "kontrol", label: "Kontrol" },
  { value: "kalibrator", label: "Kalibrator" },
  { value: "kit", label: "Kit" },
  { value: "larutan", label: "Larutan" },
];

const KOSONG = {
  nama: "",
  jenis: "reagen",
  test_kode: [],
  produsen: "",
  no_lot: "",
  kadar: "",
  syarat_simpan: "",
  peringatan: "",
  tgl_terima: "",
  tgl_kedaluwarsa: "",
  stok: "",
  satuan_stok: "",
  verifikasi_lot: "belum",
  catatan_verifikasi: "",
  status: "tersedia",
};

export function FormReagen({ open, onOpenChange, reagen, tests = [], onSaved }) {
  const simpan = useServerFn(simpanReagenFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      reagen
        ? {
            ...KOSONG,
            ...reagen,
            test_kode: Array.isArray(reagen.test_kode) ? reagen.test_kode : [],
            tgl_terima: reagen.tgl_terima || "",
            tgl_kedaluwarsa: reagen.tgl_kedaluwarsa || "",
            stok: reagen.stok ?? "",
          }
        : KOSONG
    );
  }, [open, reagen]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function toggleTest(kode) {
    setForm((f) => {
      const ada = f.test_kode.includes(kode);
      return {
        ...f,
        test_kode: ada ? f.test_kode.filter((k) => k !== kode) : [...f.test_kode, kode],
      };
    });
  }

  async function kirim() {
    if (!form.nama.trim()) {
      toast.error("Nama bahan wajib diisi");
      return;
    }
    if (!form.no_lot.trim()) {
      toast.error("Nomor lot wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: reagen?.id,
          nama: form.nama.trim(),
          jenis: form.jenis,
          test_kode: form.test_kode,
          produsen: form.produsen,
          no_lot: form.no_lot.trim(),
          kadar: form.kadar,
          syarat_simpan: form.syarat_simpan,
          peringatan: form.peringatan,
          tgl_terima: form.tgl_terima || null,
          tgl_kedaluwarsa: form.tgl_kedaluwarsa || null,
          stok: num(form.stok),
          satuan_stok: form.satuan_stok,
          verifikasi_lot: form.verifikasi_lot,
          catatan_verifikasi: form.catatan_verifikasi,
          status: form.status,
        },
      });
      toast.success(reagen ? "Bahan diperbarui" : "Bahan ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan bahan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {reagen ? "Ubah reagen / bahan" : "Tambah reagen / bahan"}
          </SheetTitle>
          {reagen?.tgl_buka ? (
            <p className="text-[11px] text-muted-foreground">
              Dibuka {formatTanggal(reagen.tgl_buka)} oleh {reagen.tgl_buka_oleh || "—"}
            </p>
          ) : null}
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Nama bahan" required>
            <Input
              value={form.nama}
              maxLength={160}
              placeholder="Contoh: Reagen Hemoglobin"
              onChange={(e) => set("nama", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Jenis" required>
              <Select value={form.jenis} onChange={(e) => set("jenis", e.target.value)}>
                {JENIS_BAHAN.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Produsen">
              <Input value={form.produsen} onChange={(e) => set("produsen", e.target.value)} />
            </Field>
            <Field label="Nomor lot" required>
              <Input value={form.no_lot} onChange={(e) => set("no_lot", e.target.value)} />
            </Field>
            <Field label="Kadar / konsentrasi">
              <Input value={form.kadar} onChange={(e) => set("kadar", e.target.value)} />
            </Field>
          </div>

          <Field label="Pemeriksaan terkait" hint="Opsional — boleh lebih dari satu.">
            <div className="max-h-36 overflow-y-auto rounded border border-input bg-white p-1.5">
              {tests.length === 0 ? (
                <p className="px-1 text-[11px] text-muted-foreground">Belum ada master pemeriksaan</p>
              ) : (
                tests.map((t) => (
                  <label
                    key={t.kode}
                    className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[12px] hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={form.test_kode.includes(t.kode)}
                      onChange={() => toggleTest(t.kode)}
                    />
                    <span className="truncate">
                      {t.kode} · {t.nama}
                    </span>
                  </label>
                ))
              )}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Syarat penyimpanan">
              <Input
                value={form.syarat_simpan}
                placeholder="Contoh: 2–8 °C"
                onChange={(e) => set("syarat_simpan", e.target.value)}
              />
            </Field>
            <Field label="Peringatan">
              <Input
                value={form.peringatan}
                placeholder="Contoh: toksik, mudah terbakar"
                onChange={(e) => set("peringatan", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal terima">
              <Input
                type="date"
                value={form.tgl_terima}
                onChange={(e) => set("tgl_terima", e.target.value)}
              />
            </Field>
            <Field label="Kedaluwarsa">
              <Input
                type="date"
                value={form.tgl_kedaluwarsa}
                onChange={(e) => set("tgl_kedaluwarsa", e.target.value)}
              />
            </Field>
            <Field label="Stok">
              <Input
                type="number"
                step="any"
                value={form.stok}
                onChange={(e) => set("stok", e.target.value)}
              />
            </Field>
            <Field label="Satuan stok">
              <Input
                value={form.satuan_stok}
                placeholder="Contoh: vial, mL"
                onChange={(e) => set("satuan_stok", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Verifikasi lot">
              <Select
                value={form.verifikasi_lot}
                onChange={(e) => set("verifikasi_lot", e.target.value)}
              >
                <option value="belum">Belum diverifikasi</option>
                <option value="lulus">Lulus</option>
                <option value="gagal">Gagal</option>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="tersedia">Tersedia</option>
                <option value="habis">Habis</option>
                <option value="kedaluwarsa">Kedaluwarsa</option>
              </Select>
            </Field>
          </div>

          <Field label="Catatan verifikasi">
            <Textarea
              rows={2}
              value={form.catatan_verifikasi}
              onChange={(e) => set("catatan_verifikasi", e.target.value)}
            />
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