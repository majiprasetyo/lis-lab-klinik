import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { laporanTatFn } from "@/lib/server-fns";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { unduhExcel } from "@/lib/unduh";

export const Route = createFileRoute("/_authed/laporan-tat")({
  component: LaporanTatPage,
  head: () => ({ meta: [{ title: "Laporan Waktu Tunggu (TAT) · LIS Labkes Purwakarta" }] }),
});

function awalBulan() {
  return `${hariIniJakarta().slice(0, 7)}-01`;
}

function labelBulan(v) {
  if (!v) return "—";
  const [y, m] = v.split("-");
  const nama = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  return `${nama[Number(m) - 1] || m} ${y}`;
}

function LaporanTatPage() {
  const [from, setFrom] = useState(awalBulan);
  const [to, setTo] = useState(hariIniJakarta);
  const [bagian, setBagian] = useState("semua");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const muat = useServerFn(laporanTatFn);

  const ambil = useCallback(async () => {
    setLoading(true);
    try {
      const res = await muat({ data: { from, to } });
      setRows(res.rows || []);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat laporan TAT");
    } finally {
      setLoading(false);
    }
  }, [from, to, muat]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const daftarBagian = useMemo(
    () => [...new Set(rows.map((r) => r.bagian).filter(Boolean))].sort(),
    [rows]
  );

  const detail = useMemo(
    () => (bagian === "semua" ? rows : rows.filter((r) => r.bagian === bagian)),
    [rows, bagian]
  );

  const ringkas = useMemo(() => {
    const map = new Map();
    detail.forEach((r) => {
      const bulan = (r.waktu_validasi || "").slice(0, 7);
      const k = `${r.bagian}|${bulan}`;
      const cur = map.get(k) || {
        bagian: r.bagian,
        bulan,
        total: 0,
        bertarget: 0,
        memenuhi: 0,
      };
      cur.total += 1;
      if (r.target && r.menit !== null) {
        cur.bertarget += 1;
        if (r.memenuhi) cur.memenuhi += 1;
      }
      map.set(k, cur);
    });
    return [...map.values()]
      .map((v) => ({
        ...v,
        persen: v.bertarget ? Math.round((v.memenuhi / v.bertarget) * 100) : null,
      }))
      .sort((a, b) => a.bagian.localeCompare(b.bagian) || a.bulan.localeCompare(b.bulan));
  }, [detail]);

  const tanpaTarget = detail.filter((r) => !r.target).length;
  const rataMenit = useMemo(() => {
    const angka = detail.filter((r) => r.menit !== null).map((r) => r.menit);
    if (!angka.length) return null;
    return Math.round(angka.reduce((a, b) => a + b, 0) / angka.length);
  }, [detail]);

  function ekspor() {
    unduhExcel(
      `laporan-tat_${from}_${to}.xls`,
      `Laporan Waktu Tunggu (TAT) ${formatTanggal(from)} – ${formatTanggal(to)} · UPTD Laboratorium Kesehatan Kabupaten Purwakarta`,
      [
        "No. Lab",
        "Pasien",
        "Bagian",
        "Pemeriksaan",
        "Terima spesimen",
        "Validasi",
        "Menit",
        "Target (menit)",
        "Sesuai target",
      ],
      detail.map((r) => [
        r.no_lab,
        r.nama_pasien,
        r.bagian,
        r.test_nama,
        formatTanggalWaktu(r.waktu_terima),
        formatTanggalWaktu(r.waktu_validasi),
        r.menit ?? "",
        r.target ?? "",
        r.memenuhi === null ? "Tanpa target" : r.memenuhi ? "Ya" : "Tidak",
      ])
    );
  }

  return (
    <div>
      <PageHeader
        title="Laporan Waktu Tunggu (TAT)"
        description="Menit dari sampling spesimen sampai hasil divalidasi, dibandingkan target TAT master pemeriksaan"
        actions={
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!detail.length}
            onClick={ekspor}
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Excel
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Bagian" className="w-[170px]">
          <Select value={bagian} onChange={(e) => setBagian(e.target.value)}>
            <option value="semua">Semua bagian</option>
            {daftarBagian.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
        <div className="ml-auto flex flex-wrap gap-2 pb-1 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Pemeriksaan: </span>
            <span className="tnum font-bold">{detail.length}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Rata-rata TAT: </span>
            <span className="tnum font-bold">{rataMenit === null ? "—" : `${rataMenit} mnt`}</span>
          </span>
          {tanpaTarget ? (
            <span className="rounded border border-yellow-300 bg-yellow-50 px-2 py-1 text-yellow-800">
              <span className="tnum font-bold">{tanpaTarget}</span> tanpa target
            </span>
          ) : null}
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Menghitung waktu tunggu…
        </p>
      ) : (
        <div className="space-y-3">
          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">Persentase sesuai target per bulan per bagian</p>
              <p className="text-[11px] text-muted-foreground">
                Hanya pemeriksaan yang memiliki target TAT pada master pemeriksaan
              </p>
            </header>
            {ringkas.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2.5 py-1.5 font-semibold">Bagian</th>
                      <th className="px-2.5 py-1.5 font-semibold">Bulan</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Pemeriksaan</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Bertarget</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Memenuhi</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Sesuai target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ringkas.map((r) => (
                      <tr
                        key={`${r.bagian}-${r.bulan}`}
                        className="border-b border-border last:border-0"
                      >
                        <td className="px-2.5 py-1.5 font-semibold">{r.bagian}</td>
                        <td className="px-2.5 py-1.5">{labelBulan(r.bulan)}</td>
                        <td className="tnum px-2.5 py-1.5 text-right">{r.total}</td>
                        <td className="tnum px-2.5 py-1.5 text-right">{r.bertarget}</td>
                        <td className="tnum px-2.5 py-1.5 text-right">{r.memenuhi}</td>
                        <td className="tnum px-2.5 py-1.5 text-right font-bold">
                          {r.persen === null ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <span
                              className={
                                r.persen >= 80
                                  ? "text-emerald-700"
                                  : r.persen >= 50
                                  ? "text-yellow-700"
                                  : "text-red-700"
                              }
                            >
                              {r.persen}%
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">
                Belum ada hasil divalidasi pada periode ini.
              </p>
            )}
          </div>

          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">Rincian per order dan pemeriksaan</p>
              <p className="text-[11px] text-muted-foreground">
                Menit dihitung dari waktu terima spesimen sampai waktu validasi hasil
              </p>
            </header>
            {detail.length ? (
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0">
                    <tr className="border-b border-border bg-muted text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2.5 py-1.5 font-semibold">No. Lab</th>
                      <th className="px-2.5 py-1.5 font-semibold">Pasien</th>
                      <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
                      <th className="px-2.5 py-1.5 font-semibold">Terima</th>
                      <th className="px-2.5 py-1.5 font-semibold">Validasi</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Menit</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Target</th>
                      <th className="px-2.5 py-1.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.map((r, i) => (
                      <tr key={`${r.order_id}-${r.test_nama}-${i}`} className="border-b border-border last:border-0">
                        <td className="tnum px-2.5 py-1.5 font-semibold">{r.no_lab}</td>
                        <td className="px-2.5 py-1.5">{r.nama_pasien}</td>
                        <td className="px-2.5 py-1.5">
                          {r.test_nama}
                          <span className="block text-[10px] text-muted-foreground">{r.bagian}</span>
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-[11px]">
                          {formatTanggalWaktu(r.waktu_terima)}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-[11px]">
                          {formatTanggalWaktu(r.waktu_validasi)}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-right font-semibold">
                          {r.menit === null ? "—" : r.menit}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-right text-muted-foreground">
                          {r.target ?? "—"}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {r.memenuhi === null ? (
                            <span className="text-[11px] text-muted-foreground">Tanpa target</span>
                          ) : r.memenuhi ? (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              Memenuhi
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-red-700">
                              Melebihi target
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">
                Tidak ada pemeriksaan pada periode ini.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}