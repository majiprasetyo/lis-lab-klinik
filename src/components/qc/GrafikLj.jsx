import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatTanggalWaktu } from "@/lib/format";
import { labelAturan, metaStatusQc } from "@/lib/qc";

function Titik({ cx, cy, payload }) {
  if (cx === null || cy === null) return null;
  const warna =
    payload?.status === "ditolak"
      ? "#dc2626"
      : payload?.status === "peringatan"
      ? "#ca8a04"
      : "#0f766e";
  return <circle cx={cx} cy={cy} r={3.2} fill={warna} stroke="#ffffff" strokeWidth={0.6} />;
}

function Keterangan({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const meta = metaStatusQc(d.status);
  return (
    <div className="rounded border border-border bg-white px-2 py-1.5 text-[11px] shadow-sm">
      <p className="font-semibold">
        Run {d.urut} · {formatTanggalWaktu(d.waktu)}
      </p>
      <p className="tnum">
        Nilai {d.nilai} · z {d.zscore ?? "—"}
      </p>
      <p className="font-semibold">{meta.label}</p>
      {d.aturan?.length ? (
        <p className="text-red-700">{d.aturan.map(labelAturan).join("; ")}</p>
      ) : null}
    </div>
  );
}

/** Grafik Levey-Jennings: garis mean, ±1SD, ±2SD, ±3SD, titik berwarna status. */
export function GrafikLj({ runs = [], mean, sd, tinggi = 300 }) {
  const data = runs.map((r, i) => ({
    urut: i + 1,
    label: `${i + 1}`,
    waktu: r.waktu,
    nilai: Number(r.nilai),
    zscore: r.zscore,
    status: r.status,
    aturan: r.aturan_dilanggar || [],
  }));

  const m = Number(mean);
  const s = Number(sd);
  const domain =
    Number.isFinite(m) && Number.isFinite(s) && s > 0
      ? [Math.floor((m - 3.6 * s) * 100) / 100, Math.ceil((m + 3.6 * s) * 100) / 100]
      : ["auto", "auto"];

  return (
    <div style={{ height: tinggi }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 18, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#94a3b8" />
          <YAxis
            domain={domain}
            tick={{ fontSize: 10 }}
            width={46}
            stroke="#94a3b8"
            tickFormatter={(v) => (Number(v).toFixed(1))}
          />
          <Tooltip content={<Keterangan />} />
          {Number.isFinite(m) && Number.isFinite(s) && s > 0 ? (
            <>
              <ReferenceLine y={m + 3 * s} stroke="#dc2626" strokeDasharray="4 3" strokeWidth={1} label={{ value: "+3SD", fontSize: 9, fill: "#dc2626", position: "right" }} />
              <ReferenceLine y={m + 2 * s} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1} label={{ value: "+2SD", fontSize: 9, fill: "#b45309", position: "right" }} />
              <ReferenceLine y={m + s} stroke="#cbd5e1" strokeDasharray="2 3" strokeWidth={1} />
              <ReferenceLine y={m} stroke="#334155" strokeWidth={1.2} label={{ value: "mean", fontSize: 9, fill: "#334155", position: "right" }} />
              <ReferenceLine y={m - s} stroke="#cbd5e1" strokeDasharray="2 3" strokeWidth={1} />
              <ReferenceLine y={m - 2 * s} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1} label={{ value: "-2SD", fontSize: 9, fill: "#b45309", position: "right" }} />
              <ReferenceLine y={m - 3 * s} stroke="#dc2626" strokeDasharray="4 3" strokeWidth={1} label={{ value: "-3SD", fontSize: 9, fill: "#dc2626", position: "right" }} />
            </>
          ) : null}
          <Line
            type="linear"
            dataKey="nilai"
            stroke="#0f766e"
            strokeWidth={1.4}
            isAnimationActive={false}
            dot={<Titik />}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}