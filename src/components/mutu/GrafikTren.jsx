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
import { NAMA_BULAN } from "@/lib/mutu";

/** Grafik tren 12 bulan satu indikator dengan garis target. */
export function GrafikTren({ indikator, periode, nilai = [] }) {
  const peta = new Map(nilai.map((v) => [v.periode, v]));
  const data = periode.map((p) => ({
    periode: p,
    bulan: (NAMA_BULAN[Number(String(p).slice(5, 7)) - 1] || p).slice(0, 3),
    nilai: peta.get(p)?.nilai ?? null,
  }));

  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 14, bottom: 0, left: -18 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="bulan" tick={{ fontSize: 10 }} stroke="#94a3b8" />
          <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" domain={[0, "auto"]} />
          <Tooltip
            formatter={(v) => [`${v ?? "—"}%`, "Capaian"]}
            labelFormatter={(_, p) => (p?.[0]?.payload?.periode ? `Periode ${p[0].payload.periode}` : "")}
            contentStyle={{ fontSize: 11, borderRadius: 4 }}
          />
          <ReferenceLine
            y={Number(indikator.target) || 0}
            stroke="#dc2626"
            strokeDasharray="4 3"
            label={{
              value: `Target ${indikator.target}%`,
              fontSize: 9,
              fill: "#dc2626",
              position: "insideTopRight",
            }}
          />
          <Line
            type="monotone"
            dataKey="nilai"
            stroke="#0f766e"
            strokeWidth={2}
            dot={{ r: 2.5 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}