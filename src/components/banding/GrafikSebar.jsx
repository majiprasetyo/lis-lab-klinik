import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

/** Sebar nilai alat A (sumbu X) vs alat B (sumbu Y) dengan garis kesetaraan. */
export function GrafikSebar({ pasangan = [], tinggi = 280 }) {
  const data = (pasangan || [])
    .map((p) => ({ a: Number(p.a), b: Number(p.b) }))
    .filter((p) => Number.isFinite(p.a) && Number.isFinite(p.b));

  if (!data.length) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded border border-dashed border-border text-[12px] text-muted-foreground">
        Belum ada pasangan data untuk digambarkan.
      </div>
    );
  }

  const semua = data.flatMap((d) => [d.a, d.b]);
  const min = Math.min(...semua);
  const max = Math.max(...semua);
  const pad = (max - min) * 0.08 || 1;

  return (
    <div style={{ height: tinggi }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
          <XAxis
            type="number"
            dataKey="a"
            domain={[min - pad, max + pad]}
            tick={{ fontSize: 10 }}
            stroke="#94a3b8"
            name="A"
          />
          <YAxis
            type="number"
            dataKey="b"
            domain={[min - pad, max + pad]}
            tick={{ fontSize: 10 }}
            width={46}
            stroke="#94a3b8"
            name="B"
          />
          <ZAxis range={[40, 40]} />
          <Tooltip
            formatter={(v, n) => [v, n === "a" ? "Alat A" : "Alat B"]}
            labelFormatter={() => ""}
            contentStyle={{ fontSize: 11 }}
          />
          <ReferenceLine
            segment={[
              { x: min - pad, y: min - pad },
              { x: max + pad, y: max + pad },
            ]}
            stroke="#94a3b8"
            strokeDasharray="4 3"
          />
          <Scatter data={data} fill="#0f766e" />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}