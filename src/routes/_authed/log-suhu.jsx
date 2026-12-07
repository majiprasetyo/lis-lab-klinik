import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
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
import { Download, Loader2, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Textarea } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canInputQc } from "@/lib/roles";
import { hariIniJakarta, formatTanggal, formatJam, angka } from "@/lib/format";
import { diLuarBatas, lokasiSuhu, teksBatas } from "@/lib/suhu";
import { unduhExcel } from "@/lib/unduh";
import { simpanSuhuFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/log-suhu")({
  component: LogSuhuPage,
  head: () => ({ meta: [{ title: "Log Suhu & Kelembaban · LIS Labkes Purwakarta" }] }),
});

function LogSuhuPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const simpan = useServerFn(simpanSuhuFn);

  const [lokasi, setLokasi] = useState([]);
  const [form, setForm] = useState({});
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulan, setBulan] = useState(hariIniJakarta().slice(0, 7));
  const [pilih, setPilih] = useState("");

  const muatKonf = useCallback(async () => {
    const set = (await daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 }))[0] || null;
    const list = lokasiSuhu(set);
    setLokasi(list);
    setPilih((p) => p || list[0]?.nama || "");
  }, []);

  const muatLog = useCallback(async () => {
    setLoading(true);
    try {
      const [y, m] = bulan.split("-").map(Number);
      const awal = `${bulan}-01`;
      const akhir = `${bulan}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
      const rows = await daftarAktif(
        "TemperatureLog",
        { tanggal: { $gte: awal, $lte: akhir } },
        { sort: "-waktu", limit: 1000 }
      );
      setLogs(rows);
    } finally {
      setLoading(false);
    }
  }, [bulan]);

  useEffect(() => {
    muatKonf();
  }, [muatKonf]);

  useEffect(() => {
    muatLog();
  }, [muatLog]);

  const konf = useMemo(() => lokasi.find((l) => l.nama === pilih), [lokasi, pilih]);

  const seri = useMemo(() => {
    const peta = new Map();
    logs
      .filter((l) => l.lokasi === pilih)
      .forEach((l) => {
        const tgl = String(l.tanggal || "").slice(0, 10);
        if (!tgl) return;
        const ada = peta.get(tgl);
        if (!ada || String(l.waktu) > String(ada.waktu)) {
          peta.set(tgl, { tanggal: tgl, hari: Number(tgl.slice(8, 10)), suhu: Number(l.suhu) });
        }
      });
    return [...peta.values()].sort((a, b) => a.hari - b.hari);
  }, [logs, pilih]);

  const terpilih = useMemo(
    () => Object.entries(form).filter(([, v]) => String(v.suhu ?? "").trim() !== ""),
    [form]
  );

  function setBaris(nama, patch) {
    setForm((prev) => ({ ...prev, [nama]: { ...(prev[nama] || {}), ...patch } }));
  }

  async function kirim() {
    if (!terpilih.length) {
      toast.error("Isi suhu minimal satu lokasi");
      return;
    }
    const baris = terpilih.map(([nama, v]) => ({
      lokasi: nama,
      suhu: v.suhu,
      kelembaban: String(v.kelembaban ?? "").trim() === "" ? null : v.kelembaban,
      tindakan: v.tindakan || "",
    }));
    setSaving(true);
    try {
      const res = await simpan({ data: { baris } });
      toast.success(`${res.dibuat} catatan suhu tersimpan`);
      setForm({});
      await muatLog();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan catatan suhu");
    } finally {
      setSaving(false);
    }
  }

  function unduh() {
    if (!logs.length) {
      toast.error("Belum ada data pada bulan ini");
      return;
    }
    unduhExcel(
      `log-suhu-${bulan}`,
      `Log suhu & kelembaban ${bulan}`,
      ["Tanggal", "Jam", "Lokasi", "Suhu (°C)", "Kelembaban (%)", "Batas", "Di luar batas", "Tindakan", "Petugas"],
      logs.map((l) => [
        formatTanggal(l.tanggal),
        formatJam(l.waktu),
        l.lokasi,
        l.suhu,
        l.kelembaban ?? "",
        `${l.batas_suhu_min ?? "—"} … ${l.batas_suhu_max ?? "—"}`,
        l.di_luar_batas ? "Ya" : "Tidak",
        l.tindakan || "",
        l.petugas_email || "",
      ])
    );
  }

  return (
    <div>
      <PageHeader
        title="Log Suhu & Kelembaban"
        description="Pemantauan suhu kulkas, freezer, dan ruang laboratorium · MFK 4.4"
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]" onClick={unduh}>
              <Download className="h-3.5 w-3.5" />
              Unduh Excel
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={kirim}
              disabled={!boleh || saving}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan ({terpilih.length})
            </Button>
          </>
        }
      />

      <Panel
        title="Input cepat"
        description="Isi beberapa lokasi sekaligus. Batas tiap lokasi diatur di halaman Pengaturan."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1 font-semibold">Lokasi</th>
                <th className="px-2 py-1 font-semibold">Batas</th>
                <th className="w-24 px-2 py-1 font-semibold">Suhu °C</th>
                <th className="w-28 px-2 py-1 font-semibold">Kelembaban %</th>
                <th className="px-2 py-1 font-semibold">Tindakan (wajib bila di luar batas)</th>
              </tr>
            </thead>
            <tbody>
              {lokasi.map((l) => {
                const v = form[l.nama] || {};
                const luar = diLuarBatas(v.suhu, v.kelembaban, l);
                return (
                  <tr key={l.nama} className="border-b border-border align-top last:border-0">
                    <td className="px-2 py-1.5 font-semibold text-foreground">{l.nama}</td>
                    <td className="px-2 py-1.5 text-[11px] text-muted-foreground">
                      {teksBatas(l)}
                    </td>
                    <td className="px-2 py-1.5">
                      <Input
                        type="number"
                        step="any"
                        value={v.suhu ?? ""}
                        disabled={!boleh}
                        onChange={(e) => setBaris(l.nama, { suhu: e.target.value })}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <Input
                        type="number"
                        step="any"
                        value={v.kelembaban ?? ""}
                        disabled={!boleh}
                        onChange={(e) => setBaris(l.nama, { kelembaban: e.target.value })}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-start gap-1.5">
                        <Textarea
                          rows={1}
                          className="min-w-[180px] text-[11px]"
                          value={v.tindakan ?? ""}
                          disabled={!boleh}
                          placeholder={luar ? "Wajib diisi — tindakan korektif" : "Opsional"}
                          onChange={(e) => setBaris(l.nama, { tindakan: e.target.value })}
                        />
                        {luar ? <StatusBadge tone="red">Luar batas</StatusBadge> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!boleh ? (
          <p className="mt-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-800">
            Hanya analis dan petugas mutu yang dapat mengisi log suhu.
          </p>
        ) : null}
      </Panel>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.4fr_1fr]">
        <Panel
          title="Tren suhu per lokasi"
          description="Nilai harian pada bulan terpilih"
          actions={
            <div className="flex gap-1.5">
              <input
                type="month"
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                className="h-7 rounded border border-input bg-white px-1.5 text-[11px]"
              />
              <select
                value={pilih}
                onChange={(e) => setPilih(e.target.value)}
                className="h-7 rounded border border-input bg-white px-1.5 text-[11px]"
              >
                {lokasi.map((l) => (
                  <option key={l.nama} value={l.nama}>
                    {l.nama}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {seri.length === 0 ? (
            <p className="rounded border border-dashed border-border px-3 py-10 text-center text-[12px] text-muted-foreground">
              Belum ada catatan suhu untuk {pilih || "lokasi ini"} pada bulan ini.
            </p>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={seri} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="hari" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
                  <Tooltip
                    formatter={(v) => [`${v} °C`, "Suhu"]}
                    labelFormatter={(l) => `Tanggal ${l}`}
                  />
                  {konf?.suhu_min !== null && konf?.suhu_min !== undefined ? (
                    <ReferenceLine y={Number(konf.suhu_min)} stroke="#dc2626" strokeDasharray="4 3" />
                  ) : null}
                  {konf?.suhu_max !== null && konf?.suhu_max !== undefined ? (
                    <ReferenceLine y={Number(konf.suhu_max)} stroke="#dc2626" strokeDasharray="4 3" />
                  ) : null}
                  <Line type="monotone" dataKey="suhu" stroke="#0f766e" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Riwayat bulan ini" description={`${logs.length} catatan`}>
          <div className="max-h-[240px] overflow-y-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1 font-semibold">Waktu</th>
                  <th className="px-2 py-1 font-semibold">Lokasi</th>
                  <th className="px-2 py-1 font-semibold">Suhu</th>
                  <th className="px-2 py-1 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-2 py-3 text-center text-muted-foreground">
                      Memuat…
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-2 py-3 text-center text-muted-foreground">
                      Belum ada catatan
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id} className="border-b border-border align-top last:border-0">
                      <td className="px-2 py-1.5 tnum text-[11px]">
                        {formatTanggal(l.waktu)} {formatJam(l.waktu)}
                      </td>
                      <td className="px-2 py-1.5">{l.lokasi}</td>
                      <td className="px-2 py-1.5 tnum">
                        {angka(l.suhu, 1)} °C
                        {l.kelembaban !== null && l.kelembaban !== undefined ? (
                          <span className="text-[10px] text-muted-foreground">
                            {" "}
                            · {angka(l.kelembaban, 0)} %
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-1.5">
                        <StatusBadge tone={l.di_luar_batas ? "red" : "green"}>
                          {l.di_luar_batas ? "Luar batas" : "Normal"}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}