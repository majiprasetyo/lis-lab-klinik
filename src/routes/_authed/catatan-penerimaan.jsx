import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, FileText, Loader2, RefreshCw, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canLihatCatatanPenerimaan } from "@/lib/roles";
import { catatanPenerimaanSampelFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { labelKondisiSpesimen } from "@/lib/catatan-penerimaan";
import { metaOrder } from "@/lib/order-meta";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { unduhExcel } from "@/lib/unduh";
import { unduhTabelPdf } from "@/lib/mutu-pdf";

export const Route = createFileRoute("/_authed/catatan-penerimaan")({
  component: CatatanPenerimaanPage,
  head: () => ({ meta: [{ title: "Catatan Penerimaan Sampel · LIS Labkes Purwakarta" }] }),
});

function awalBulan() {
  return `${hariIniJakarta().slice(0, 7)}-01`;
}

function CatatanPenerimaanPage() {
  const { user } = useAuth();
  const boleh = canLihatCatatanPenerimaan(user);

  const [from, setFrom] = useState(awalBulan);
  const [to, setTo] = useState(hariIniJakarta);
  const [statusFilter, setStatusFilter] = useState("semua");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kop, setKop] = useState(null);
  const muatFn = useServerFn(catatanPenerimaanSampelFn);

  useEffect(() => {
    if (!boleh) return;
    daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 })
      .then((res) => setKop(res[0] || null))
      .catch(() => setKop(null));
  }, [boleh]);

  const ambil = useCallback(async () => {
    if (!boleh) return;
    setLoading(true);
    try {
      const res = await muatFn({ data: { from, to } });
      setRows(res.rows || []);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat catatan penerimaan sampel");
    } finally {
      setLoading(false);
    }
  }, [boleh, from, to, muatFn]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "semua" && r.status_order !== statusFilter) return false;
      if (!kata) return true;
      return [r.no_lab, r.barcode, r.no_rm, r.nama_pasien, r.jenis_spesimen, r.pemeriksaan, r.petugas]
        .join(" ")
        .toLowerCase()
        .includes(kata);
    });
  }, [rows, statusFilter, q]);

  const jumlahOrder = useMemo(() => new Set(tampil.map((r) => r.order_id)).size, [tampil]);
  const jumlahKeluar = useMemo(
    () => tampil.filter((r) => ["selesai", "diserahkan"].includes(r.status_order)).length,
    [tampil]
  );

  function eksporExcel() {
    unduhExcel(
      `catatan-penerimaan-sampel_${from}_${to}.xls`,
      `Catatan Penerimaan Sampel (${formatTanggal(from)} – ${formatTanggal(to)}) · UPTD Laboratorium Kesehatan Kabupaten Purwakarta`,
      [
        "No",
        "Waktu Terima",
        "Waktu Sampling",
        "No. Lab",
        "Barcode",
        "No. RM",
        "Nama Pasien",
        "Dokter / Pengirim",
        "Jenis Spesimen",
        "Volume",
        "Lokasi Ambil",
        "Kondisi",
        "Pemeriksaan",
        "Status Order",
        "Waktu Hasil / Validasi",
        "Petugas",
      ],
      tampil.map((r, i) => [
        i + 1,
        formatTanggalWaktu(r.waktu_terima),
        formatTanggalWaktu(r.waktu_ambil),
        r.no_lab,
        r.barcode,
        r.no_rm,
        r.nama_pasien,
        r.pengirim || "—",
        r.jenis_spesimen,
        r.volume || "—",
        r.lokasi_ambil || "—",
        labelKondisiSpesimen(r.kondisi),
        r.pemeriksaan || "—",
        metaOrder(r.status_order).label,
        formatTanggalWaktu(r.waktu_hasil),
        r.petugas || "—",
      ])
    );
  }

  function eksporPdf() {
    unduhTabelPdf({
      kop,
      judul: "Catatan Penerimaan Sampel",
      subjudul: `Order diperiksa & hasil keluar · periode ${formatTanggal(from)} s/d ${formatTanggal(to)}`,
      file: `catatan-penerimaan-sampel-${from}_${to}`,
      bagian: [
        {
          judul: `Daftar penerimaan spesimen (${tampil.length} spesimen · ${jumlahOrder} order)`,
          kolom: [
            { key: "no", label: "No" },
            { key: "waktu", label: "Waktu terima" },
            { key: "kode", label: "No. lab / Barcode" },
            { key: "pasien", label: "Pasien" },
            { key: "spesimen", label: "Spesimen" },
            { key: "kondisi", label: "Kondisi" },
            { key: "status", label: "Status" },
            { key: "petugas", label: "Petugas" },
          ],
          lebar: [9, 28, 32, 34, 24, 15, 18, 22],
          baris: tampil.map((r, i) => ({
            no: i + 1,
            waktu: formatTanggalWaktu(r.waktu_terima),
            kode: r.barcode || r.no_lab,
            pasien: r.nama_pasien,
            spesimen: r.jenis_spesimen,
            kondisi: labelKondisiSpesimen(r.kondisi),
            status: metaOrder(r.status_order).label,
            petugas: r.petugas || "—",
          })),
        },
      ],
    });
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">
          Catatan penerimaan sampel tidak tersedia untuk peran Anda.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Catatan Penerimaan Sampel"
        description="Arsip otomatis penerimaan spesimen untuk order yang sudah diperiksa atau hasilnya sudah keluar"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={loading}
              onClick={ambil}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Segarkan
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!tampil.length}
              onClick={eksporExcel}
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!tampil.length}
              onClick={eksporPdf}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF berkop
            </Button>
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Status order" className="w-[180px]">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="semua">Diperiksa & hasil keluar</option>
            <option value="diperiksa">Diperiksa</option>
            <option value="selesai">Selesai (tervalidasi)</option>
            <option value="diserahkan">Diserahkan</option>
          </Select>
        </Field>
        <Field label="Cari" className="min-w-[210px] flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              className="pl-7"
              placeholder="No. lab, barcode, nama pasien, spesimen…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </Field>
        <div className="flex flex-wrap gap-1.5 pb-0.5 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Spesimen: </span>
            <span className="tnum font-bold">{tampil.length}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            <span className="text-muted-foreground">Order: </span>
            <span className="tnum font-bold">{jumlahOrder}</span>
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-800">
            <span>Hasil keluar: </span>
            <span className="tnum font-bold">{jumlahKeluar}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat catatan penerimaan sampel…
        </p>
      ) : (
        <div className="overflow-hidden rounded border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="w-10 px-2.5 py-2 font-semibold">No</th>
                  <th className="px-2.5 py-2 font-semibold">Waktu terima</th>
                  <th className="px-2.5 py-2 font-semibold">No. lab / Barcode</th>
                  <th className="px-2.5 py-2 font-semibold">Pasien</th>
                  <th className="px-2.5 py-2 font-semibold">Spesimen</th>
                  <th className="px-2.5 py-2 font-semibold">Pemeriksaan</th>
                  <th className="px-2.5 py-2 font-semibold">Kondisi</th>
                  <th className="px-2.5 py-2 font-semibold">Status</th>
                  <th className="px-2.5 py-2 font-semibold">Petugas</th>
                </tr>
              </thead>
              <tbody>
                {tampil.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                      Belum ada catatan penerimaan sampel pada periode dan filter ini.
                    </td>
                  </tr>
                ) : (
                  tampil.map((r, idx) => {
                    const st = metaOrder(r.status_order);
                    return (
                      <tr
                        key={r.id}
                        className="border-b border-border align-top last:border-0 hover:bg-muted/30"
                      >
                        <td className="tnum px-2.5 py-2 text-muted-foreground">{idx + 1}</td>
                        <td className="tnum whitespace-nowrap px-2.5 py-2">
                          <p className="font-medium">{formatTanggalWaktu(r.waktu_terima)}</p>
                          {r.waktu_hasil ? (
                            <p className="text-[10.5px] text-muted-foreground">
                              Hasil: {formatTanggalWaktu(r.waktu_hasil)}
                            </p>
                          ) : null}
                        </td>
                        <td className="tnum whitespace-nowrap px-2.5 py-2">
                          <Link
                            to="/order/$orderId"
                            params={{ orderId: r.order_id }}
                            className="font-semibold text-primary hover:underline"
                          >
                            {r.no_lab}
                          </Link>
                          {r.barcode ? (
                            <p className="font-mono text-[10.5px] text-muted-foreground">
                              {r.barcode}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-2">
                          <p className="font-semibold">{r.nama_pasien}</p>
                          <p className="tnum text-[10.5px] text-muted-foreground">
                            {r.no_rm || "—"}
                            {r.pengirim ? ` · ${r.pengirim}` : ""}
                          </p>
                        </td>
                        <td className="px-2.5 py-2">
                          <p className="font-medium">{r.jenis_spesimen || "—"}</p>
                          {r.volume || r.lokasi_ambil ? (
                            <p className="text-[10.5px] text-muted-foreground">
                              {[r.volume, r.lokasi_ambil].filter(Boolean).join(" · ")}
                            </p>
                          ) : null}
                        </td>
                        <td className="max-w-[240px] px-2.5 py-2 text-[11.5px] text-muted-foreground">
                          {r.pemeriksaan || "—"}
                        </td>
                        <td className="px-2.5 py-2">
                          <StatusBadge tone={r.kondisi === "tidak_baik" ? "red" : "green"}>
                            {labelKondisiSpesimen(r.kondisi)}
                          </StatusBadge>
                          {r.catatan_kondisi ? (
                            <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                              {r.catatan_kondisi}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-2">
                          <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                        </td>
                        <td className="px-2.5 py-2 text-[11.5px]">{r.petugas || "—"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
