import { Check } from "lucide-react";
import { JENIS_TUJUAN_SURAT, TUJUAN_SURAT } from "@/lib/tujuan-surat";
import { cn } from "@/lib/utils";

/** Pertanyaan pertama order: pemeriksaan lab, permohonan surat, atau keduanya (mis. MCU). */
export function TujuanKunjunganField({ lab, surat, onLab, onSurat, disabled }) {
  const pilihan = [
    {
      kunci: "lab",
      judul: "Pemeriksaan laboratorium",
      penuh: "Dengan pengantar, konsultasi dokter, atau permintaan sendiri",
      aktif: lab,
      klik: onLab,
    },
    ...JENIS_TUJUAN_SURAT.map((j) => ({
      kunci: j,
      judul: TUJUAN_SURAT[j].label,
      penuh: TUJUAN_SURAT[j].penuh,
      aktif: surat.includes(j),
      klik: () => onSurat(j),
    })),
  ];
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-foreground">Tujuan kunjungan?</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {pilihan.map((p) => (
          <button
            key={p.kunci}
            type="button"
            disabled={disabled}
            aria-pressed={p.aktif}
            onClick={p.klik}
            className={cn(
              "rounded border px-3 py-2 text-left transition-colors disabled:opacity-60",
              p.aktif
                ? "border-primary bg-primary/5"
                : "border-border bg-white hover:border-primary/40"
            )}
          >
            <span className="flex items-center justify-between gap-1 text-[13px] font-semibold text-foreground">
              {p.judul}
              {p.aktif ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" /> : null}
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              {p.penuh}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Boleh pilih lebih dari satu, mis. cek lab / MCU sekaligus minta surat. Paket untuk surat langsung terpilih.
      </p>
    </div>
  );
}
