import { KEPERLUAN_UMUM } from "@/lib/surat";
import { TUJUAN_SURAT, labelTujuanSurat } from "@/lib/tujuan-surat";
import { cn } from "@/lib/utils";

/** Isian pemohon surat: keperluan + satu pernyataan persetujuan. */
export function PermohonanSuratForm({ form, set }) {
  return (
    <div className="space-y-2.5">
      <div id="isian-keperluan-surat">
        <label className="block">
          <span className="text-[12px] font-semibold text-foreground">
            Keperluan surat<span className="ml-0.5 text-red-600">*</span>
          </span>
          <input
            value={form.keperluan_surat}
            onChange={(e) => set("keperluan_surat", e.target.value)}
            maxLength={200}
            placeholder="Pilih di bawah atau ketik sendiri"
            className="mt-1 h-8 w-full rounded-md border border-input bg-white px-2.5 text-[13px]"
          />
        </label>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {KEPERLUAN_UMUM.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={form.keperluan_surat === k}
              onClick={() => set("keperluan_surat", k)}
              className={cn(
                "rounded border px-2 py-1 text-[12px]",
                form.keperluan_surat === k
                  ? "border-primary bg-primary/5 font-semibold"
                  : "border-border bg-white hover:border-primary/40"
              )}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      <label
        id="isian-persetujuan-surat"
        className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900"
      >
        <input
          type="checkbox"
          className="mt-0.5"
          checked={!!form.aps_pernyataan}
          onChange={(e) => set("aps_pernyataan", e.target.checked)}
        />
        <span>
          <b>Pemohon menyetujui</b> pemeriksaan ini atas kemauan sendiri untuk pembuatan{" "}
          {labelTujuanSurat(form.tujuan_surat)}, dan memahami:{" "}
          {form.tujuan_surat.map((j) => TUJUAN_SURAT[j].syarat).join(" ")}
        </span>
      </label>
    </div>
  );
}
