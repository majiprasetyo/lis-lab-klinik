import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileText, Loader2, Upload } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, num } from "@/components/common/Field";
import { base44 } from "@/api/base44Client";
import { simpanEqaFn } from "@/lib/server-fns";
import { KATEGORI_EQE, bulat, metaKategoriEqa } from "@/lib/qc";
import { hariIniJakarta } from "@/lib/format";

const KOSONG = {
  penyelenggara: "",
  tahun: "",
  siklus: "",
  test_kode: "",
  nilai_lab: "",
  nilai_target: "",
  sd_atau_batas: "",
  tanggal_kirim: "",
  batas_kirim: "",
  tindak_lanjut: "",
  manual: false,
  kategori: "memuaskan",
  berkas_laporan: "",
  berkas_nama: "",
};

export function FormEqa({ open, onOpenChange, tests = [], onSaved }) {
  const simpan = useServerFn(simpanEqaFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ ...KOSONG, tahun: String(hariIniJakarta().slice(0, 4)) });
  }, [open]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const hitung = useMemo(() => {
    const lab = num(form.nilai_lab);
    const target = num(form.nilai_target);
    const sd = num(form.sd_atau_batas);
    if (lab !== null && target !== null && sd !== null && sd > 0) {
      const z = (lab - target) / sd;
      const abs = Math.abs(z);
      return {
        skor: bulat(z, 2),
        satuan: "z",
        kategori: abs <= 2 ? "memuaskan" : abs <= 3 ? "peringatan" : "tidak_memuaskan",
      };
    }
    if (lab !== null && target !== null && target !== 0) {
      const persen = (lab / target) * 100;
      return {
        skor: bulat(persen, 1),
        satuan: "%",
        kategori: persen >= 80 ? "memuaskan" : "tidak_memuaskan",
      };
    }
    return { skor: null, satuan: "", kategori: "memuaskan" };
  }, [form.nilai_lab, form.nilai_target, form.sd_atau_batas]);

  const kategori = form.manual ? form.kategori : hitung.kategori;
  const meta = metaKategoriEqa(kategori);

  async function unggah(file) {
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setForm((f) => ({ ...f, berkas_laporan: file_uri, berkas_nama: file.name }));
      toast.success("Berkas laporan diunggah");
    } catch {
      toast.error("Gagal mengunggah berkas");
    } finally {
      setUploading(false);
    }
  }

  async function kirim() {
    if (!form.test_kode) {
      toast.error("Pemeriksaan wajib dipilih");
      return;
    }
    if (!form.penyelenggara.trim() || !form.siklus.trim()) {
      toast.error("Penyelenggara dan siklus wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          penyelenggara: form.penyelenggara.trim(),
          tahun: Number(form.tahun),
          siklus: form.siklus.trim(),
          test_kode: form.test_kode,
          nilai_lab: num(form.nilai_lab),
          nilai_target: num(form.nilai_target),
          sd_atau_batas: num(form.sd_atau_batas),
          manual: !!form.manual,
          kategori: form.manual ? form.kategori : undefined,
          tanggal_kirim: form.tanggal_kirim || null,
          batas_kirim: form.batas_kirim || null,
          tindak_lanjut: form.tindak_lanjut.trim(),
          berkas_laporan: form.berkas_laporan || "",
          berkas_nama: form.berkas_nama || "",
        },
      });
      toast.success(`Parameter PME disimpan — ${meta.label}`);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan parameter PME");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[480px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Parameter PME</SheetTitle>
          <p className="text-[11px] text-muted-foreground">
            Skor z (atau persen) dan kategori dihitung otomatis dari nilai lab vs target
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Penyelenggara" required>
              <Input
                value={form.penyelenggara}
                maxLength={160}
                onChange={(e) => set("penyelenggara", e.target.value)}
                placeholder="KAN / RSCM / …"
              />
            </Field>
            <Field label="Tahun" required>
              <Input
                type="number"
                value={form.tahun}
                onChange={(e) => set("tahun", e.target.value)}
              />
            </Field>
            <Field label="Siklus" required>
              <Input
                value={form.siklus}
                maxLength={80}
                onChange={(e) => set("siklus", e.target.value)}
                placeholder="Siklus 1 / Februari"
              />
            </Field>
            <Field label="Pemeriksaan" required>
              <Select value={form.test_kode} onChange={(e) => set("test_kode", e.target.value)}>
                <option value="">— Pilih —</option>
                {tests.map((t) => (
                  <option key={t.kode} value={t.kode}>
                    {t.kode} · {t.nama}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Nilai lab">
              <Input
                type="number"
                step="any"
                value={form.nilai_lab}
                onChange={(e) => set("nilai_lab", e.target.value)}
              />
            </Field>
            <Field label="Nilai target">
              <Input
                type="number"
                step="any"
                value={form.nilai_target}
                onChange={(e) => set("nilai_target", e.target.value)}
              />
            </Field>
            <Field label="SD / batas">
              <Input
                type="number"
                step="any"
                value={form.sd_atau_batas}
                onChange={(e) => set("sd_atau_batas", e.target.value)}
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded border border-border bg-white px-2 py-1">
              Skor{" "}
              <span className="tnum font-bold">
                {hitung.skor === null ? "—" : `${hitung.skor}${hitung.satuan}`}
              </span>
            </span>
            <span
              className={`rounded border px-2 py-1 font-bold ${
                meta.tone === "green"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : meta.tone === "yellow"
                  ? "border-yellow-300 bg-yellow-50 text-yellow-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {meta.label}
            </span>
            <label className="ml-auto inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={!!form.manual}
                onChange={(e) => set("manual", e.target.checked)}
              />
              Kategori manual
            </label>
            {form.manual ? (
              <Select
                value={form.kategori}
                onChange={(e) => set("kategori", e.target.value)}
                className="h-7 w-[150px]"
              >
                {KATEGORI_EQE.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal kirim">
              <Input
                type="date"
                value={form.tanggal_kirim}
                onChange={(e) => set("tanggal_kirim", e.target.value)}
              />
            </Field>
            <Field label="Batas kirim">
              <Input
                type="date"
                value={form.batas_kirim}
                onChange={(e) => set("batas_kirim", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Tindak lanjut">
            <Textarea
              rows={2}
              maxLength={600}
              value={form.tindak_lanjut}
              onChange={(e) => set("tindak_lanjut", e.target.value)}
            />
          </Field>

          <Field label="Berkas laporan" hint="PDF hasil evaluasi penyelenggara">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-3 text-[12px] font-medium hover:bg-accent">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Pilih berkas
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => unggah(e.target.files?.[0])}
                />
              </label>
              {form.berkas_nama ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <FileText className="h-3.5 w-3.5" />
                  {form.berkas_nama}
                </span>
              ) : null}
            </div>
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