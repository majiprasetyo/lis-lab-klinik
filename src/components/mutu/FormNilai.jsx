import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Calculator, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import { hitungNilaiIndikatorFn, simpanNilaiIndikatorFn } from "@/lib/server-fns";
import { labelPeriode, periodeHariIni } from "@/lib/mutu";
import { angka } from "@/lib/format";

const KOSONG = {
  periode: "",
  nilai: "",
  numerator: "",
  denominator: "",
  analisis: "",
  rencana_tindak_lanjut: "",
  sumber: "manual",
};

/** Isi / hitung nilai indikator untuk satu periode. */
export function FormNilai({ open, onOpenChange, indikator, periodeAwal, onSaved }) {
  const hitung = useServerFn(hitungNilaiIndikatorFn);
  const simpan = useServerFn(simpanNilaiIndikatorFn);
  const [form, setForm] = useState(KOSONG);
  const [info, setInfo] = useState(null);
  const [menghitung, setMenghitung] = useState(false);
  const [saving, setSaving] = useState(false);

  const otomatis = indikator?.sumber_otomatis && indikator.sumber_otomatis !== "manual";

  useEffect(() => {
    if (!open) return;
    setInfo(null);
    setForm({
      ...KOSONG,
      periode: periodeAwal || periodeHariIni(),
      sumber: otomatis ? "otomatis" : "manual",
    });
  }, [open, periodeAwal, otomatis]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function jalankanHitung() {
    if (!form.periode) {
      toast.error("Pilih periode terlebih dahulu");
      return;
    }
    setMenghitung(true);
    try {
      const res = await hitung({ data: { indicator_id: indikator.id, periode: form.periode } });
      setInfo(res);
      if (res.manual) {
        toast.info("Indikator ini diisi manual — masukkan nilai capaian");
        return;
      }
      setForm((f) => ({
        ...f,
        nilai: res.nilai === null ? "" : String(res.nilai),
        numerator: res.numerator === null ? "" : String(res.numerator),
        denominator: res.denominator === null ? "" : String(res.denominator),
        sumber: "otomatis",
      }));
      if (res.nilai === null) {
        toast.warning("Belum ada data pada periode ini");
      } else {
        toast.success(`Nilai ${res.nilai}% (${res.numerator}/${res.denominator})`);
      }
    } catch (err) {
      toast.error(err?.message || "Gagal menghitung nilai");
    } finally {
      setMenghitung(false);
    }
  }

  async function kirim() {
    if (form.nilai === "" || Number.isNaN(Number(form.nilai))) {
      toast.error("Nilai capaian wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          indicator_id: indikator.id,
          periode: form.periode,
          nilai: Number(form.nilai),
          numerator: form.numerator === "" ? null : Number(form.numerator),
          denominator: form.denominator === "" ? null : Number(form.denominator),
          analisis: form.analisis.trim(),
          rencana_tindak_lanjut: form.rencana_tindak_lanjut.trim(),
          sumber: form.sumber,
        },
      });
      toast.success("Nilai indikator tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan nilai");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">Nilai indikator</SheetTitle>
          <p className="text-[11px] text-muted-foreground">{indikator?.nama}</p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Periode" required hint={labelPeriode(form.periode)}>
              <Input
                type="month"
                value={form.periode}
                onChange={(e) => set("periode", e.target.value)}
              />
            </Field>
            <Field label="Nilai capaian (%)" required>
              <Input
                type="number"
                step="0.01"
                value={form.nilai}
                onChange={(e) => set("nilai", e.target.value)}
                placeholder="Masukkan angka"
              />
            </Field>
          </div>

          {otomatis ? (
            <div className="rounded border border-border bg-muted/40 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-foreground">
                  Dihitung otomatis dari data aplikasi
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-[11px]"
                  disabled={menghitung}
                  onClick={jalankanHitung}
                >
                  {menghitung ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Calculator className="h-3 w-3" />
                  )}
                  Hitung bulan ini
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Field label="Numerator">
                  <Input
                    type="number"
                    value={form.numerator}
                    onChange={(e) => set("numerator", e.target.value)}
                  />
                </Field>
                <Field label="Denominator">
                  <Input
                    type="number"
                    value={form.denominator}
                    onChange={(e) => set("denominator", e.target.value)}
                  />
                </Field>
              </div>
            </div>
          ) : null}

          {info?.perlu_analisis ? (
            <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-snug text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Perubahan &gt; 20% dari periode sebelumnya ({info.sebelumnya}% → {angka(info.nilai, 2)}%).
              Analisis wajib diisi.
            </p>
          ) : null}

          <Field label="Analisis" hint="Wajib bila nilai berubah lebih dari 20% dari periode sebelumnya">
            <Textarea
              rows={3}
              maxLength={1500}
              value={form.analisis}
              onChange={(e) => set("analisis", e.target.value)}
              placeholder="Penyebab capaian, kendala, dan faktor yang memengaruhi"
            />
          </Field>

          <Field label="Rencana tindak lanjut">
            <Textarea
              rows={3}
              maxLength={1500}
              value={form.rencana_tindak_lanjut}
              onChange={(e) => set("rencana_tindak_lanjut", e.target.value)}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan nilai
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}