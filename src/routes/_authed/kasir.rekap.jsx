import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Download, Loader2, Lock, Paperclip } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir } from "@/lib/roles";
import { rekapKasFn, tutupKasFn } from "@/lib/server-fns";
import { formatTanggalWaktu, hariIniJakarta, rupiah } from "@/lib/format";
import { labelJenis, labelMetode, metaBayar } from "@/lib/kasir";
import { unduhExcel } from "@/lib/unduh";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/kasir/rekap")({
  component: RekapKasPage,
  head: () => ({ meta: [{ title: "Rekap & Setoran Kas · LIS Labkes Purwakarta" }] }),
});

const KARTU = [
  { key: "tunai", label: "Tunai" },
  { key: "qris", label: "QRIS" },
  { key: "transfer", label: "Transfer" },
  { key: "pembebasan_nilai", label: "Pembebasan (nilai)" },
  { key: "tagihan_instansi", label: "Tagihan instansi" },
  { key: "pembatalan", label: "Pembatalan / refund" },
];

function RekapKasPage() {
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const rekapFn = useServerFn(rekapKasFn);
  const tutupFn = useServerFn(tutupKasFn);

  const [tanggal, setTanggal] = useState(() => hariIniJakarta());
  const [kasir, setKasir] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(false);
  const [noSts, setNoSts] = useState("");
  const [bukti, setBukti] = useState(null);
  const [unggah, setUnggah] = useState(false);
  const [busy, setBusy] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rekapFn({
        data: { tanggal, ...(kasir ? { kasir_email: kasir } : {}) },
      });
      setData(res);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat rekap kas.");
    } finally {
      setLoading(false);
    }
  }, [rekapFn, tanggal, kasir]);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  const opsiKasir = useMemo(() => {
    const set = new Set();
    (data?.baris || []).forEach((b) => b.kasir_email && set.add(b.kasir_email));
    (data?.setoran || []).forEach((s) => s.kasir_email && set.add(s.kasir_email));
    return [...set];
  }, [data]);

  const ringkas = data?.ringkas || {};
  const sudahTutup = (data?.setoran || []).length > 0;

  function eksporHarian() {
    if (!data) return;
    unduhExcel(
      `rekap-kas-${tanggal}`,
      `Rekap Kas ${tanggal}`,
      [
        "Kuitansi",
        "No. lab",
        "Pasien",
        "Jenis",
        "Metode",
        "No. referensi",
        "Total",
        "Status",
        "Kasir",
        "Waktu",
      ],
      (data.baris || []).map((r) => [
        r.no_kwitansi,
        r.no_lab,
        r.nama_pasien,
        labelJenis(r.jenis_bayar),
        labelMetode(r.metode),
        r.no_referensi || "",
        r.total,
        r.status,
        r.kasir_email,
        formatTanggalWaktu(r.waktu_bayar),
      ])
    );
  }

  async function eksporBulanan() {
    const mulai = new Date(`${tanggal.slice(0, 7)}-01T00:00:00+07:00`).toISOString();
    const [tahun, bulan] = tanggal.split("-").map(Number);
    const akhir = new Date(
      Date.UTC(tahun, bulan, 0, 23, 59, 59, 999) - 7 * 3600 * 1000
    ).toISOString();
    try {
      const res = await base44.entities.Payment.filter(
        { waktu_bayar: { $gte: mulai, $lte: akhir }, is_deleted: { $ne: true } },
        { sort: "waktu_bayar", limit: 2000 }
      );
      const rows = Array.isArray(res) ? res : res?.items || [];
      unduhExcel(
        `rekap-kas-bulanan-${tanggal.slice(0, 7)}`,
        `Rekap Kas Bulanan ${tanggal.slice(0, 7)}`,
        [
          "Tanggal",
          "Kuitansi",
          "No. lab",
          "Pasien",
          "Jenis",
          "Metode",
          "No. referensi",
          "Total",
          "Status",
          "Kasir",
        ],
        rows.map((r) => [
          formatTanggalWaktu(r.waktu_bayar),
          r.no_kwitansi,
          r.no_lab,
          r.nama_pasien,
          labelJenis(r.jenis_bayar),
          labelMetode(r.metode),
          r.no_referensi || "",
          r.total,
          r.status,
          r.kasir_email,
        ])
      );
    } catch (err) {
      toast.error(err?.message || "Gagal mengekspor rekap bulanan.");
    }
  }

  async function pilihBukti(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUnggah(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setBukti({ file_uri, nama: file.name });
    } catch (err) {
      toast.error(err?.message || "Gagal mengunggah bukti setor.");
    } finally {
      setUnggah(false);
      e.target.value = "";
    }
  }

  async function tutupKas() {
    setBusy(true);
    try {
      await tutupFn({
        data: {
          tanggal,
          no_sts: noSts,
          bukti_setor: bukti?.file_uri || "",
          bukti_setor_nama: bukti?.nama || "",
        },
      });
      toast.success("Kas ditutup. Transaksi tanggal ini terkunci.");
      setDialog(false);
      setNoSts("");
      setBukti(null);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menutup kas.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Modul kasir tidak tersedia untuk peran Anda.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rekap & Setoran Kas"
        description="Rekap penerimaan per tanggal dan per kasir, penutupan kas, dan ekspor laporan."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/kasir">
              <ArrowLeft className="h-4 w-4" /> Kasir
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Tanggal">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
        <Field label="Kasir">
          <Select value={kasir} onChange={(e) => setKasir(e.target.value)}>
            <option value="">Semua kasir</option>
            {opsiKasir.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2 pb-1">
          <Button size="sm" variant="outline" onClick={eksporHarian}>
            <Download className="h-3.5 w-3.5" /> Ekspor harian
          </Button>
          <Button size="sm" variant="outline" onClick={eksporBulanan}>
            <Download className="h-3.5 w-3.5" /> Ekspor bulanan
          </Button>
          {transaksi ? (
            <Button size="sm" onClick={() => setDialog(true)} disabled={sudahTutup}>
              <Lock className="h-3.5 w-3.5" /> {sudahTutup ? "Kas sudah ditutup" : "Tutup kas"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {KARTU.map((k) => (
          <div key={k.key} className="rounded-lg border border-border bg-card px-3 py-2">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{k.label}</p>
            <p className="tnum text-[15px] font-semibold">Rp {rupiah(ringkas[k.key] || 0)}</p>
          </div>
        ))}
        <div className="rounded-lg border border-primary/40 bg-accent px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total setor tunai</p>
          <p className="tnum text-[15px] font-bold">Rp {rupiah(ringkas.tunai || 0)}</p>
        </div>
        <div className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Jumlah transaksi</p>
          <p className="tnum text-[15px] font-semibold">{ringkas.jumlah_transaksi || 0}</p>
        </div>
        <div className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total penerimaan</p>
          <p className="tnum text-[15px] font-semibold">Rp {rupiah(ringkas.total || 0)}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-[12px]">
          <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Kuitansi</th>
              <th className="px-3 py-2">No. lab / pasien</th>
              <th className="px-3 py-2">Jenis / metode</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Kasir</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  Memuat rekap…
                </td>
              </tr>
            ) : (data?.baris || []).length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  Tidak ada transaksi pada tanggal ini.
                </td>
              </tr>
            ) : (
              data.baris.map((r) => {
                const mb = metaBayar(r.status);
                return (
                  <tr key={r.id} className="border-t border-border">
                    <td className="tnum px-3 py-2 font-semibold">{r.no_kwitansi}</td>
                    <td className="px-3 py-2">
                      <p className="tnum">{r.no_lab}</p>
                      <p className="text-[11px] text-muted-foreground">{r.nama_pasien}</p>
                    </td>
                    <td className="px-3 py-2">
                      {labelJenis(r.jenis_bayar)}
                      {r.metode ? ` · ${labelMetode(r.metode)}` : ""}
                      {["qris", "transfer"].includes(r.metode) ? (
                        <p
                          className={
                            "tnum text-[11px] " +
                            (r.no_referensi ? "text-muted-foreground" : "font-semibold text-red-700")
                          }
                        >
                          Ref {r.no_referensi || "belum dicatat"}
                        </p>
                      ) : null}
                    </td>
                    <td className="tnum px-3 py-2 text-right">{rupiah(r.total)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={mb.tone}>{mb.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2 text-[11px]">{r.kasir_email}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {(data?.setoran || []).length ? (
        <div className="rounded-lg border border-border bg-card">
          <p className="border-b border-border px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Penutupan kas
          </p>
          <div className="divide-y divide-border">
            {data.setoran.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12px]">
                <span>
                  {s.kasir_email} · ditutup {formatTanggalWaktu(s.waktu_tutup)}
                </span>
                <span className="tnum">
                  Tunai Rp {rupiah(s.total_setor_tunai)} · Total Rp {rupiah(s.total)}
                  {s.no_sts ? ` · STS ${s.no_sts}` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tutup kas {tanggal}</DialogTitle>
            <DialogDescription>
              Rekap harian disimpan dan transaksi tanggal ini terkunci untuk kasir Anda.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="No. STS / bukti setor ke kas daerah (opsional)">
              <Input value={noSts} onChange={(e) => setNoSts(e.target.value)} />
            </Field>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-2 py-1.5 text-[12px] font-semibold">
              {unggah ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
              {bukti ? "Ganti bukti setor" : "Unggah bukti setor (opsional)"}
              <input type="file" className="hidden" accept="image/*,application/pdf" onChange={pilihBukti} />
            </label>
            {bukti ? <p className="truncate text-[11px] text-muted-foreground">{bukti.nama}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>
              Batal
            </Button>
            <Button onClick={tutupKas} disabled={busy || unggah}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Tutup kas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}