import { SUMBER_PERMINTAAN } from "@/lib/konsul";
import { cn } from "@/lib/utils";

const JUDUL = {
  pengantar_luar: "Ya — ada surat pengantar",
  konsul_dokter_jaga: "Tidak — konsul dokter jaga",
};

/** Pertanyaan wajib sumber permintaan order. */
export function SumberPermintaanField({ value, onChange }) {
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-foreground">
        Bawa surat pengantar?<span className="ml-0.5 text-red-600">*</span>
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SUMBER_PERMINTAAN.map((s) => {
          const aktif = value === s.value;
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => onChange(s.value)}
              aria-pressed={aktif}
              className={cn(
                "rounded border px-3 py-2 text-left transition-colors",
                aktif
                  ? "border-primary bg-primary/5"
                  : "border-border bg-white hover:border-primary/40"
              )}
            >
              <span className="block text-[13px] font-semibold text-foreground">
                {JUDUL[s.value]}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                {s.penuh}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Tanpa surat pengantar, order masuk antrean Konsul Dokter Jaga — pemeriksaan ditentukan
        dokter jaga, bukan petugas pendaftaran.
      </p>
    </div>
  );
}