import { rupiah } from "@/lib/format";
import { terbilang } from "@/lib/kasir";

/** Rekap per jenis tes + total klaim keseluruhan (angka & terbilang). */
export function RekapKlaimPerTes({ rekap = [], total = 0, pemeriksaan = 0 }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <table className="w-full text-[12px]">
        <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Nama tes</th>
            <th className="px-3 py-2 text-right">Jumlah</th>
            <th className="px-3 py-2 text-right">Tarif</th>
            <th className="px-3 py-2 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {rekap.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                Belum ada pemeriksaan yang diklaim pada periode ini.
              </td>
            </tr>
          ) : (
            rekap.map((r) => (
              <tr key={r.test_kode} className="border-t border-border">
                <td className="px-3 py-1.5 font-semibold">{r.test_nama}</td>
                <td className="tnum px-3 py-1.5 text-right">{r.jumlah}</td>
                <td className="tnum px-3 py-1.5 text-right">{rupiah(r.tarif)}</td>
                <td className="tnum px-3 py-1.5 text-right">{rupiah(r.subtotal)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot className="border-t-2 border-border bg-muted/40">
          <tr>
            <td className="px-3 py-2 font-bold">Total klaim</td>
            <td className="tnum px-3 py-2 text-right font-semibold">{pemeriksaan}</td>
            <td />
            <td className="tnum px-3 py-2 text-right text-[13px] font-bold">Rp {rupiah(total)}</td>
          </tr>
          <tr>
            <td colSpan={4} className="px-3 pb-2 text-[11px] italic text-muted-foreground">
              Terbilang: {terbilang(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}