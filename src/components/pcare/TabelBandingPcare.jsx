import { formatTanggal } from "@/lib/format";
import { PCARE_FIELDS, samaPcare, tampilPcare } from "@/lib/pcare";

/** Bandingkan data pasien LIS dengan data PCare; nilai pasien tidak ditimpa otomatis. */
export function TabelBandingPcare({ patient, hasil, onTerapkan }) {
  if (!patient || !hasil) return null;
  return (
    <div className="overflow-hidden rounded border border-border">
      <p className="border-b border-border bg-muted/60 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        Data pasien dibandingkan PCare
      </p>
      <ul className="divide-y divide-border">
        {PCARE_FIELDS.map(({ kunci, label }) => {
          const nilaiPasien = String(patient[kunci] || "").trim();
          const nilaiPcare = hasil[kunci] || "";
          const sama = samaPcare(kunci, nilaiPasien, nilaiPcare);
          return (
            <li key={kunci} className="flex items-center gap-2 px-2 py-1 text-[11px]">
              <span className="w-[74px] shrink-0 text-muted-foreground">{label}</span>
              <span className="min-w-0 flex-1 truncate">
                {nilaiPasien
                  ? kunci === "tgl_lahir"
                    ? formatTanggal(nilaiPasien)
                    : tampilPcare(kunci, nilaiPasien)
                  : "—"}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {nilaiPcare
                  ? kunci === "tgl_lahir"
                    ? formatTanggal(nilaiPcare)
                    : tampilPcare(kunci, nilaiPcare)
                  : "—"}
              </span>
              {!nilaiPcare || sama ? (
                <span className="shrink-0 text-[10px] font-semibold text-emerald-700">
                  {sama ? "Sama" : ""}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onTerapkan({ [kunci]: nilaiPcare }, false)}
                  className="shrink-0 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  {nilaiPasien ? "Berbeda — pakai PCare" : "Isi dari PCare"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}