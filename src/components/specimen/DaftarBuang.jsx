import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal, hariIniJakarta, sisaHari } from "@/lib/format";
import { daftarAktif } from "@/lib/lab-api";
import { tandaiDibuangFn } from "@/lib/server-fns";

function lewat(dateStr) {
  const s = sisaHari(dateStr);
  if (s === null) return "—";
  if (s < 0) return `lewat ${Math.abs(s)} hari`;
  if (s === 0) return "hari ini";
  return `${s} hari lagi`;
}

/** Spesimen yang sudah melewati rencana buang — ditandai dibuang (siapa & kapan tercatat). */
export function DaftarBuang({ onChanged }) {
  const tandai = useServerFn(tandaiDibuangFn);
  const hariIni = hariIniJakarta();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [proses, setProses] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(
        await daftarAktif(
          "Specimen",
          { status: "diterima", rencana_buang: { $lte: hariIni } },
          { sort: "rencana_buang", limit: 200 }
        )
      );
    } finally {
      setLoading(false);
    }
  }, [hariIni]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function buang(sp) {
    setProses(sp.id);
    try {
      await tandai({ data: { id: sp.id } });
      toast.success(`Spesimen ${sp.barcode} ditandai dibuang`);
      muat();
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menandai dibuang");
    } finally {
      setProses("");
    }
  }

  return (
    <div className="rounded border border-border bg-card">
      <header className="border-b border-border px-3 py-2">
        <p className="text-[13px] font-bold text-foreground">Spesimen siap dibuang</p>
        <p className="text-[11px] text-muted-foreground">
          Sudah melewati rencana buang — petugas dan waktu pemusnahan tercatat
        </p>
      </header>

      <div className="p-3">
        {loading ? (
          <p className="text-[12px] text-muted-foreground">Memuat spesimen…</p>
        ) : rows.length ? (
          <ul className="space-y-1.5">
            {rows.map((sp) => (
              <li
                key={sp.id}
                className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1.5"
              >
                <span className="tnum text-[12px] font-semibold">{sp.barcode}</span>
                <span className="text-[12px]">{sp.jenis_spesimen}</span>
                <span className="text-[11px] text-muted-foreground">
                  {sp.lokasi_simpan || "lokasi belum diisi"}
                </span>
                <StatusBadge tone="red">
                  {formatTanggal(sp.rencana_buang)} · {lewat(sp.rencana_buang)}
                </StatusBadge>
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-auto h-7 gap-1 text-[11px]"
                  disabled={proses === sp.id}
                  onClick={() => buang(sp)}
                >
                  {proses === sp.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  Tandai dibuang
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded border border-dashed border-border px-3 py-3 text-center text-[12px] text-muted-foreground">
            Tidak ada spesimen yang melewati rencana buang.
          </p>
        )}
      </div>
    </div>
  );
}