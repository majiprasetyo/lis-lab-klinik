import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, num } from "@/components/common/Field";
import { GrafikSebar } from "@/components/banding/GrafikSebar";
import { simpanBandingFn } from "@/lib/server-fns";
import { bulat, hitungBanding, parsePasangan } from "@/lib/qc";
import { hariIniJakarta } from "@/lib/format";

const KOSONG = {
  test_kode: "",
  alat_a: "",
  alat_b: "",
  tanggal: "",
  batas_terima: "10",
  catatan: "",
  tempel: "",
};

export function FormBanding({ open, onOpenChange, tests = [], onSaved }) {
  const simpan = useServerFn(simpanBandingFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ ...KOSONG, tanggal: hariIniJakarta() });
  }, [open]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const pasangan = useMemo(() => parsePasangan(form.tempel), [form.tempel]);
  const hasil = useMemo(() => hitungBanding(pasangan), [pasangan]);
  const batas = num(form.batas_terima) ?? 10;
  const lulus =
    hasil.bias_persen !== null &&
    Math.abs(hasil.bias_persen) <= batas &&
    (hasil.r === null || hasil.r >= 0.975);

  async function kirim() {
    if (!form.test_kode) {
      toast.error("Pemeriksaan wajib dipilih");
      return;
    }
    if (!form.alat_a.trim() || !form.alat_b.trim()) {
      toast.error("Alat/metode A dan B wajib diisi");
      return;
    }
    if (pasangan.length < 2) {
      toast.error("Tempel minimal dua pasangan data (A dan B)");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          test_kode: form.test_kode,
          alat_a: form.alat_a.trim(),
          alat_b: form.alat_b.trim(),
          tanggal: form.tanggal || hariIniJakarta(),
          batas_terima: batas,
          catatan: form.catatan.trim(),
          pasangan_data: pasangan,
        },
      });
      toast.success(`Uji banding disimpan — ${lulus ? "lulus" : "tidak lulus"}`);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan uji banding");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[560px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Uji banding dua alat / metode</SheetTitle>
          <p className="text-[11px] text-muted-foreground">
            PM 1.2 — kesimpulan lulus bila |bias| ≤ batas terima dan r ≥ 0,975
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Pemeriksaan" required>
            <Select value={form.test_kode} onChange={(e) => set("test_kode", e.target.value)}>
              <option value="">— Pilih pemeriksaan —</option>
              {tests.map((t) => (
                <option key={t.kode} value={t.kode}>
                  {t.kode} · {t.nama}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Alat / metode A" required>
              <Input value={form.alat_a} onChange={(e) => set("alat_a", e.target.value)} />
            </Field>
            <Field label="Alat / metode B" required>
              <Input value={form.alat_b} onChange={(e) => set("alat_b", e.target.value)} />
            </Field>
            <Field label="Tanggal" required>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
            <Field label="Batas terima bias (%)">
              <Input
                type="number"
                step="any"
                value={form.batas_terima}
                onChange={(e) => set("batas_terima", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Pasangan data A dan B"
            required
            hint="Tempel dua kolom dari Excel (A lalu B, dipisah tab) — satu pasangan per baris"
          >
            <Textarea
              rows={6}
              value={form.tempel}
              onChange={(e) => set("tempel", e.target.value)}
              placeholder={"12,5\t12,8\n35,2\t34,9\n…"}
              className="font-mono text-[11px]"
            />
          </Field>

          {pasangan.length ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="rounded border border-border bg-white px-2 py-1">
                  n <span className="tnum font-bold">{hasil.n}</span>
                </span>
                <span className="rounded border border-border bg-white px-2 py-1">
                  Rata selisih{" "}
                  <span className="tnum font-bold">{bulat(hasil.rata_selisih, 3) ?? "—"}</span>
                </span>
                <span className="rounded border border-border bg-white px-2 py-1">
                  Bias{" "}
                  <span className="tnum font-bold">
                    {hasil.bias_persen === null ? "—" : `${bulat(hasil.bias_persen, 2)}%`}
                  </span>
                </span>
                <span className="rounded border border-border bg-white px-2 py-1">
                  r <span className="tnum font-bold">{bulat(hasil.r, 4) ?? "—"}</span>
                </span>
                <span
                  className={`rounded border px-2 py-1 font-bold ${
                    lulus
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {lulus ? "Lulus" : "Tidak lulus"}
                </span>
              </div>
              <GrafikSebar pasangan={pasangan} tinggi={240} />
            </div>
          ) : null}

          <Field label="Catatan">
            <Textarea
              rows={2}
              maxLength={600}
              value={form.catatan}
              onChange={(e) => set("catatan", e.target.value)}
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