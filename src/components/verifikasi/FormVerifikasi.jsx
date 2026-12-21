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
import { simpanVerifikasiMetodeFn } from "@/lib/server-fns";
import { bulat, hitungVerifikasi, parseAngka, parsePasangan } from "@/lib/qc";
import { hariIniJakarta } from "@/lib/format";

const KOSONG = {
  test_kode: "",
  alat: "",
  tanggal: "",
  cv_target: "5",
  bias_target: "10",
  rentang_terverifikasi: "",
  catatan: "",
  tempel_presisi: "",
  tempel_akurasi: "",
};

export function FormVerifikasi({ open, onOpenChange, tests = [], onSaved }) {
  const simpan = useServerFn(simpanVerifikasiMetodeFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ ...KOSONG, tanggal: hariIniJakarta() });
  }, [open]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const presisi = useMemo(() => parseAngka(form.tempel_presisi), [form.tempel_presisi]);
  const akurasi = useMemo(
    () => parsePasangan(form.tempel_akurasi).map((p) => ({ target: p.a, terukur: p.b })),
    [form.tempel_akurasi]
  );
  const hasil = useMemo(() => hitungVerifikasi(presisi, akurasi), [presisi, akurasi]);

  const cvTarget = num(form.cv_target) ?? 0;
  const biasTarget = num(form.bias_target) ?? 0;
  const lulus =
    hasil.cv !== null &&
    hasil.cv <= cvTarget &&
    hasil.bias !== null &&
    Math.abs(hasil.bias) <= biasTarget;

  async function kirim() {
    if (!form.test_kode) {
      toast.error("Pemeriksaan wajib dipilih");
      return;
    }
    if (presisi.length < 2) {
      toast.error("Isi minimal dua nilai replikasi untuk presisi");
      return;
    }
    if (!akurasi.length) {
      toast.error("Isi data akurasi (target dan terukur)");
      return;
    }
    if (!(cvTarget > 0) || !(biasTarget > 0)) {
      toast.error("CV target dan bias target wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          test_kode: form.test_kode,
          alat: form.alat.trim(),
          tanggal: form.tanggal || hariIniJakarta(),
          cv_target: cvTarget,
          bias_target: biasTarget,
          rentang_terverifikasi: form.rentang_terverifikasi.trim(),
          catatan: form.catatan.trim(),
          data_presisi: presisi,
          data_akurasi: akurasi,
        },
      });
      toast.success(`Verifikasi metode disimpan — ${lulus ? "lulus" : "tidak lulus"}`);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan verifikasi metode");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[520px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Verifikasi / validasi metode</SheetTitle>
          <p className="text-[11px] text-muted-foreground">
            PM 1.3 — CV% presisi dan bias% akurasi dihitung otomatis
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
            <Field label="Alat / metode">
              <Input value={form.alat} onChange={(e) => set("alat", e.target.value)} />
            </Field>
            <Field label="Tanggal" required>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
            <Field label="CV target (%)" required>
              <Input
                type="number"
                step="any"
                value={form.cv_target}
                onChange={(e) => set("cv_target", e.target.value)}
              />
            </Field>
            <Field label="Bias target (%)" required>
              <Input
                type="number"
                step="any"
                value={form.bias_target}
                onChange={(e) => set("bias_target", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Data presisi (replikasi)"
            required
            hint="Pisahkan dengan spasi, koma, atau baris baru"
          >
            <Textarea
              rows={4}
              value={form.tempel_presisi}
              onChange={(e) => set("tempel_presisi", e.target.value)}
              placeholder="98,1  97,6  98,4  97,9  98,2"
              className="font-mono text-[11px]"
            />
          </Field>

          <Field
            label="Data akurasi (target dan terukur)"
            required
            hint="Dua kolom: nilai target lalu hasil terukur, dipisah tab"
          >
            <Textarea
              rows={4}
              value={form.tempel_akurasi}
              onChange={(e) => set("tempel_akurasi", e.target.value)}
              placeholder={"100\t98,5\n200\t197,2"}
              className="font-mono text-[11px]"
            />
          </Field>

          <Field label="Rentang terverifikasi">
            <Input
              value={form.rentang_terverifikasi}
              maxLength={160}
              onChange={(e) => set("rentang_terverifikasi", e.target.value)}
              placeholder="Contoh: 10–500 mg/dL"
            />
          </Field>

          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded border border-border bg-white px-2 py-1">
              n presisi <span className="tnum font-bold">{hasil.n}</span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              CV{" "}
              <span className="tnum font-bold">
                {hasil.cv === null ? "—" : `${bulat(hasil.cv, 2)}%`}
              </span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              Bias{" "}
              <span className="tnum font-bold">
                {hasil.bias === null ? "—" : `${bulat(hasil.bias, 2)}%`}
              </span>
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