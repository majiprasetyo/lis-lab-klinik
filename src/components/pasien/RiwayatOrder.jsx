import { Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/common/StatusBadge";
import { metaOrder } from "@/lib/order-meta";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";

export function RiwayatOrder({ orders, loading }) {
  if (loading) {
    return <p className="text-[12px] text-muted-foreground">Memuat riwayat order…</p>;
  }
  if (!orders.length) {
    return (
      <p className="rounded border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
        Belum ada order untuk pasien ini.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-border bg-card">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-2.5 py-1.5 font-semibold">No. lab</th>
            <th className="px-2.5 py-1.5 font-semibold">Tanggal</th>
            <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
            <th className="px-2.5 py-1.5 font-semibold">Prioritas</th>
            <th className="px-2.5 py-1.5 font-semibold">Status</th>
            <th className="px-2.5 py-1.5" />
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const m = metaOrder(o.status);
            return (
              <tr key={o.id} className="border-b border-border last:border-0 hover:bg-accent/60">
                <td className="tnum px-2.5 py-1.5 font-semibold">{o.no_lab}</td>
                <td className="px-2.5 py-1.5">{formatTanggalWaktu(o.tgl_permintaan)}</td>
                <td className="max-w-[240px] truncate px-2.5 py-1.5">{o.bagian || "—"}</td>
                <td className="px-2.5 py-1.5">
                  <StatusBadge tone={o.prioritas === "cito" ? "red" : "gray"}>
                    {o.prioritas === "cito" ? "Cito" : "Rutin"}
                  </StatusBadge>
                </td>
                <td className="px-2.5 py-1.5">
                  <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                </td>
                <td className="px-2.5 py-1.5 text-right">
                  <Link
                    to="/order/$orderId"
                    params={{ orderId: o.id }}
                    className="text-[11px] font-semibold text-primary underline"
                  >
                    Buka
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}