import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { MEDIA_LAPOR } from "@/lib/hasil";
import { unduhExcel } from "@/lib/unduh";

export const Route = createFileRoute("/_authed/rekap-nilai-kritis")({
  component: RekapKritisPage,
  head: () => ({ meta: [{ title: "Rekap Nilai Kritis · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function labelMedia(v) {
  return MEDIA_LAPOR.find((m) => m.value === v)?.label || v || "—";
}

function RekapKritisPage() {
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -29));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [laporan, setLaporan] = useState([]);
  const [hasil, setHasil] = useState([]);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const mulai = new Date(`${from}T00:00:00+07:00`).toISOString();
      const selesai = new Date(`${to}T23:59:59.999+07:00`).toISOString();
      const laporanList = await daftarAktif(
        "CriticalReport",
        { waktu_lapor: { $gte: mulai, $lte: selesai } },
        { sort: "-waktu_lapor", limit: 500 }
      );
      const ids = [...new Set(laporanList.map((l) => l.result_id).filter(Boolean))];
      const hasilList = ids.length
        ? await daftarAktif("Result", { id: { $in: ids } }, { limit: 500 })
        : [];
      setLaporan(laporanList);
      setHasil(hasilList);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const detail = useMemo(() => {
    const peta = new Map(hasil.map((h) => [h.id, h]));
    return laporan.map((l) => {
      const r = peta.get(l.result_id);
      const menit =
        r?.waktu_validasi && l.waktu_lapor
          ? Math.round((new Date(l.waktu_lapor) - new Date(r.waktu_validasi)) / 60000)
          : null;
      return {
        ...l,
        menit,
        waktu_validasi: r?.waktu_validasi || "",
        flag: r?.flag || "",
        satuan: r?.satuan || "",
      };
    });
  }, [laporan, hasil]);

  const perParameter = useMemo(() => {
    const map = new Map();
    detail.forEach((d) => {
      const k = d.test_nama || "—";
      const cur =
        map.get(k) || {
          test_nama: k,
          jumlah: 0,
          total: 0,
          hitung: 0,
          min: null,
          max: null,
          penerima: new Set(),
        };
      cur.jumlah += 1;
      if (d.menit !== null) {
        cur.total += d.menit;
        cur.hitung += 1;
        cur.min = cur.min === null ? d.menit : Math.min(cur.min, d.menit);
        cur.max = cur.max === null ? d.menit : Math.max(cur.max, d.menit);
      }
      if (d.penerima_nama) cur.penerima.add(d.penerima_nama);
      map.set(k, cur);
    });
    return [...map.values()]
      .map((c) => ({ ...c, rata: c.hitung ? Math.round(c.total / c.hitung) : null }))
      .sort((a, b) => b.jumlah - a.jumlah);
  }, [detail]);

  const totalKasus = detail.length;
  const rataSemua = useMemo(() => {
    const angka = detail.filter((d) => d.menit !== null).map((d) => d.menit);
    if (!angka.length) return null;
    return Math.round(angka.reduce((a, b) => a + b, 0) / angka.length);
  }, [detail]);

  function ekspor() {
    const kolom = [
      "Waktu lapor",
      "No. lab",
      "Parameter",
      "Nilai",
      "Divalidasi",
      "Selisih (menit)",
      "Penerima",
      "Jabatan",
      "Media",
      "Dilaporkan oleh",
      "Catatan",
    ];
    const baris = detail.map((d) => [
      formatTanggalWaktu(d.waktu_lapor),
      d.no_lab,
      d.test_nama,
      `${d.nilai}${d.satuan ? ` ${d.satuan}` : ""}`,
      formatTanggalWaktu(d.waktu_validasi),
      d.menit ?? "",
      d.penerima_nama,
      d.penerima_jabatan || "",
      labelMedia(d.media),
      d.dilaporkan_oleh_email,
      d.catatan || "",
    ]);
    unduhExcel(
      `rekap-nilai-kritis_${from}_${to}.xls`,
      `Rekap Nilai Kritis ${formatTanggal(from)} – ${formatTanggal(to)} · UPTD Laboratorium Kesehatan Kabupaten Purwakarta`,
      kolom,
      baris
    );
  }

  return (
    <div>
      <PageHeader
        title="Rekap Nilai Kritis"
        description="Jumlah kasus per parameter dan selisih waktu validasi ke pelaporan"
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
        <div className="ml-auto flex flex-wrap gap-2 pb-1 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Kasus: </span>
            <span className="tnum font-bold">{totalKasus}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Parameter: </span>
            <span className="tnum font-bold">{perParameter.length}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Rata-rata lapor: </span>
            <span className="tnum font-bold">{rataSemua === null ? "—" : `${rataSemua} mnt`}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat rekap nilai kritis…
        </p>
      ) : (
        <div className="space-y-3">
          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">Rekap per parameter</p>
              <p className="text-[11px] text-muted-foreground">
                Jumlah kasus dan selisih menit antara validasi dan pelaporan
              </p>
            </header>
            {perParameter.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2.5 py-1.5 font-semibold">Parameter</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Kasus</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Rata-rata</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Tercepat</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Terlama</th>
                      <th className="px-2.5 py-1.5 font-semibold">Penerima</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perParameter.map((p) => (
                      <tr key={p.test_nama} className="border-b border-border last:border-0">
                        <td className="px-2.5 py-1.5 font-semibold">{p.test_nama}</td>
                        <td className="tnum px-2.5 py-1.5 text-right font-bold">{p.jumlah}</td>
                        <td className="tnum px-2.5 py-1.5 text-right">
                          {p.rata === null ? "—" : `${p.rata} mnt`}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-right text-muted-foreground">
                          {p.min === null ? "—" : `${p.min} mnt`}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-right text-muted-foreground">
                          {p.max === null ? "—" : `${p.max} mnt`}
                        </td>
                        <td className="px-2.5 py-1.5 text-[11px] text-muted-foreground">
                          {[...p.penerima].join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">
                Tidak ada laporan nilai kritis pada periode ini.
              </p>
            )}
          </div>

          {detail.length ? (
            <div className="rounded border border-border bg-card">
              <header className="border-b border-border px-3 py-2">
                <p className="text-[13px] font-bold">Daftar pelaporan</p>
                <p className="text-[11px] text-muted-foreground">
                  Bukti pelaporan hasil kritis untuk Dinas Kesehatan dan akreditasi
                </p>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2.5 py-1.5 font-semibold">Waktu lapor</th>
                      <th className="px-2.5 py-1.5 font-semibold">No. lab</th>
                      <th className="px-2.5 py-1.5 font-semibold">Parameter</th>
                      <th className="px-2.5 py-1.5 font-semibold">Nilai</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">Selisih</th>
                      <th className="px-2.5 py-1.5 font-semibold">Penerima</th>
                      <th className="px-2.5 py-1.5 font-semibold">Media</th>
                      <th className="px-2.5 py-1.5 font-semibold">Pelapor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.map((d) => (
                      <tr key={d.id} className="border-b border-border last:border-0">
                        <td className="tnum px-2.5 py-1.5">{formatTanggalWaktu(d.waktu_lapor)}</td>
                        <td className="tnum px-2.5 py-1.5 font-semibold">{d.no_lab}</td>
                        <td className="px-2.5 py-1.5">{d.test_nama}</td>
                        <td className="tnum px-2.5 py-1.5 font-bold text-red-700">
                          {d.nilai}
                          {d.satuan ? ` ${d.satuan}` : ""}
                        </td>
                        <td className="tnum px-2.5 py-1.5 text-right">
                          {d.menit === null ? "—" : `${d.menit} mnt`}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {d.penerima_nama}
                          {d.penerima_jabatan ? (
                            <span className="block text-[10px] text-muted-foreground">
                              {d.penerima_jabatan}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-1.5 text-[11px]">{labelMedia(d.media)}</td>
                        <td className="px-2.5 py-1.5 text-[11px] text-muted-foreground">
                          {d.dilaporkan_oleh_email}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}