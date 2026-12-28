import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { angka, formatTanggal } from "@/lib/format";
import { satuanTren, susunTren, titikTren } from "@/lib/rekam-medis";

const formatAngka = (v) => angka(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1);

function Keterangan({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded border border-border bg-white px-2 py-1.5 text-[11px] shadow-sm">
      <p className="tnum text-[13px] font-bold">{d.teks}</p>
      <p className="text-muted-foreground">
        {formatTanggal(d.waktu)} · {d.sumber}
      </p>
    </div>
  );
}

function Grafik({ baris, titik }) {
  const satuan = satuanTren(baris);
  return (
    <div className="rounded border border-border bg-card p-3">
      <p className="text-[13px] font-bold">
        {baris.label}
        {satuan ? <span className="font-normal text-muted-foreground"> · {satuan}</span> : null}
      </p>
      {baris.rujukan ? (
        <p className="text-[11px] text-muted-foreground">Rujukan LIS: {baris.rujukan}</p>
      ) : null}
      <div className="mt-2 h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={titik} margin={{ top: 8, right: 24, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#e8edf2" />
            <XAxis
              dataKey="waktu"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={formatTanggal}
              tick={{ fontSize: 11 }}
              minTickGap={24}
              stroke="#94a3b8"
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={formatAngka}
              tick={{ fontSize: 11 }}
              width={60}
              stroke="#94a3b8"
            />
            <Tooltip content={<Keterangan />} />
            <Line
              type="linear"
              dataKey="nilai"
              stroke="#0369a1"
              strokeWidth={2}
              isAnimationActive={false}
              dot={{ r: 4, fill: "#0369a1", stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Perkembangan tiap tes antar-kunjungan: tabel tes × tanggal + grafik tes terpilih. */
export function TrenTes({ kunjungan }) {
  const { baris, kolom } = useMemo(() => susunTren(kunjungan), [kunjungan]);
  const titik = useMemo(
    () => new Map(baris.map((b) => [b.kunci, titikTren(b, kolom)])),
    [baris, kolom]
  );
  const [pilih, setPilih] = useState("");
  const bisaGrafik = (b) => titik.get(b.kunci).length > 1;
  const aktif = baris.find((b) => b.kunci === pilih && bisaGrafik(b)) || baris.find(bisaGrafik);

  if (!baris.length) {
    return (
      <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[12px] text-muted-foreground">
        Belum ada tes yang diperiksa lebih dari sekali pada periode ini.
      </p>
    );
  }

  let bagian = "";
  return (
    <div className="space-y-3">
      {aktif ? <Grafik baris={aktif} titik={titik.get(aktif.kunci)} /> : null}
      <p className="text-[11px] text-muted-foreground">
        Klik nama tes untuk melihat grafiknya. Hasil e-Labkesda tidak memuat satuan, dan metode atau
        alatnya bisa berbeda dengan LIS.
      </p>
      <div
        className="overflow-x-auto rounded border border-border bg-card"
        tabIndex={0}
        role="region"
        aria-label="Tabel perkembangan hasil"
      >
        <table className="text-[12px]">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-[11px] text-muted-foreground">
              <th className="sticky left-0 z-10 min-w-[170px] bg-muted px-2.5 py-1.5">Tes</th>
              {kolom.map((k) => (
                <th key={k.id} className="tnum whitespace-nowrap px-2.5 py-1.5 font-semibold">
                  {formatTanggal(k.waktu)}
                  <span className="block font-normal">{k.sumber}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.flatMap((b) => {
              const judul = b.bagian !== bagian;
              bagian = b.bagian;
              return [
                judul ? (
                  <tr key={`j-${b.kunci}`} className="border-b border-border">
                    <td className="sticky left-0 bg-card px-2.5 pb-1 pt-2 text-[11px] font-bold text-muted-foreground">
                      {b.bagian}
                    </td>
                    <td colSpan={kolom.length} />
                  </tr>
                ) : null,
                <tr key={b.kunci} className="border-b border-border last:border-0">
                  <th
                    scope="row"
                    className={`sticky left-0 px-2.5 py-1 text-left font-medium ${
                      aktif?.kunci === b.kunci ? "bg-accent" : "bg-card"
                    }`}
                  >
                    {bisaGrafik(b) ? (
                      <button
                        type="button"
                        aria-pressed={aktif?.kunci === b.kunci}
                        onClick={() => setPilih(b.kunci)}
                        className="text-left text-primary hover:underline"
                      >
                        {b.label}
                      </button>
                    ) : (
                      b.label
                    )}
                  </th>
                  {kolom.map((k) => {
                    const h = b.isi[k.id];
                    return (
                      <td
                        key={k.id}
                        className={`tnum max-w-[180px] px-2.5 py-1 align-top ${
                          h?.abnormal ? "font-bold text-red-700" : ""
                        }`}
                      >
                        {h ? h.nilai : <span className="text-muted-foreground">·</span>}
                        {h?.abnormal && !h.nilai.includes("*") ? "*" : ""}
                        {h?.satuan ? (
                          <span className="ml-1 whitespace-nowrap text-[10px] font-normal text-muted-foreground">
                            {h.satuan}
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
