import { WARNA_SEL_MATRIKS, skorRisiko, tingkatDariSkor } from "@/lib/mutu";
import { cn } from "@/lib/utils";

const SKALA = [1, 2, 3, 4, 5];

/** Matriks risiko 5x5 berwarna (dampak x kemungkinan). */
export function MatriksRisiko({ risiko = [], onPilih, dipilih }) {
  function jumlah(dampak, kemungkinan) {
    return risiko.filter(
      (r) => Number(r.dampak) === dampak && Number(r.kemungkinan) === kemungkinan
    ).length;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[360px] border-collapse text-center">
        <thead>
          <tr>
            <th className="w-24 p-1 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Kemungkinan \ Dampak
            </th>
            {SKALA.map((d) => (
              <th key={d} className="p-1 text-[10px] font-semibold text-muted-foreground">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[5, 4, 3, 2, 1].map((k) => (
            <tr key={k}>
              <th className="p-1 text-[10px] font-semibold text-muted-foreground">{k}</th>
              {SKALA.map((d) => {
                const skor = skorRisiko(d, k);
                const tingkat = tingkatDariSkor(skor);
                const n = jumlah(d, k);
                const aktif = dipilih?.dampak === d && dipilih?.kemungkinan === k;
                return (
                  <td key={d} className="p-0.5">
                    <button
                      type="button"
                      onClick={() => onPilih?.(d, k)}
                      title={`Dampak ${d} × kemungkinan ${k} = ${skor} (${tingkat})`}
                      className={cn(
                        "flex h-11 w-full flex-col items-center justify-center rounded border transition",
                        WARNA_SEL_MATRIKS[tingkat],
                        aktif
                          ? "border-primary ring-2 ring-primary/50"
                          : "border-white/70 hover:ring-2 hover:ring-primary/30"
                      )}
                    >
                      <span className="text-[10px] font-semibold opacity-70">{skor}</span>
                      <span className="text-[12px] font-bold leading-none">{n || ""}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-muted-foreground">
        {["rendah", "sedang", "tinggi", "ekstrem"].map((t) => (
          <span key={t} className="inline-flex items-center gap-1">
            <span className={cn("h-2.5 w-2.5 rounded-sm border", WARNA_SEL_MATRIKS[t])} />
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}