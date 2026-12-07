import { StatusBadge } from "@/components/common/StatusBadge";
import { metaItem } from "@/lib/order-meta";

export function OrderItemsTable({ items, loading, onUbahRujukan }) {
  if (loading) {
    return <p className="px-1 text-[12px] text-muted-foreground">Memuat pemeriksaan…</p>;
  }
  if (!items.length) {
    return (
      <p className="rounded border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
        Belum ada pemeriksaan pada order ini.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-border">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-2.5 py-1.5 font-semibold">Kode</th>
            <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
            <th className="px-2.5 py-1.5 font-semibold">Bagian</th>
            <th className="px-2.5 py-1.5 font-semibold">Spesimen</th>
            <th className="px-2.5 py-1.5 font-semibold">Volume</th>
            <th className="px-2.5 py-1.5 font-semibold">Lab rujukan</th>
            <th className="px-2.5 py-1.5 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const m = metaItem(it.status);
            return (
              <tr key={it.id} className="border-b border-border last:border-0">
                <td className="tnum px-2.5 py-1.5 font-semibold">{it.test_kode}</td>
                <td className="px-2.5 py-1.5">{it.test_nama}</td>
                <td className="px-2.5 py-1.5 text-muted-foreground">{it.bagian || "—"}</td>
                <td className="px-2.5 py-1.5">{it.jenis_spesimen || "—"}</td>
                <td className="tnum px-2.5 py-1.5">{it.volume_spesimen || "—"}</td>
                <td className="px-2.5 py-1.5">
                  {onUbahRujukan ? (
                    <input
                      key={`${it.id}-${it.lab_rujukan || ""}`}
                      defaultValue={it.lab_rujukan || ""}
                      maxLength={120}
                      placeholder="Opsional"
                      className="h-7 w-[130px] rounded border border-input bg-white px-1.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                      onBlur={(e) => onUbahRujukan(it, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                  ) : (
                    <span className="text-muted-foreground">{it.lab_rujukan || "—"}</span>
                  )}
                </td>
                <td className="px-2.5 py-1.5">
                  <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}