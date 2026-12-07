import { StatusBadge } from "@/components/common/StatusBadge";
import { metaOrder } from "@/lib/order-meta";

/** Ringkasan order untuk layar sampling & penerimaan. */
export function RingkasOrder({ order }) {
  const m = metaOrder(order.status);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-border bg-card px-3 py-2 text-[12px]">
      <span className="tnum font-semibold">{order.no_lab}</span>
      <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
      {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
      <span className="text-muted-foreground">
        Pengirim <span className="font-semibold text-foreground">{order.pengirim_nama || "—"}</span>
      </span>
      <span className="tnum text-muted-foreground">{order.pengirim_telp || "—"}</span>
      <span className="text-muted-foreground">
        Ruang <span className="font-semibold text-foreground">{order.asal_ruang || "—"}</span>
      </span>
      <span className="max-w-[280px] truncate text-muted-foreground">
        Diagnosis <span className="font-semibold text-foreground">{order.diagnosis_klinis || "—"}</span>
      </span>
    </div>
  );
}