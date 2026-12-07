import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BukaBerkas } from "@/components/staff/BerkasField";
import { InstrumentSheet } from "@/components/fasilitas/InstrumentSheet";
import { InstrumentLogSheet } from "@/components/fasilitas/InstrumentLogSheet";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canInputQc } from "@/lib/roles";
import { formatTanggal, sisaHari } from "@/lib/format";
import { alatBermasalah, jadwalPerAlat, metaJenisLog, metaStatusAlat, teksJadwal } from "@/lib/alat";

export const Route = createFileRoute("/_authed/alat/$instrumentId")({
  component: KartuAlatPage,
  head: () => ({ meta: [{ title: "Kartu Alat · LIS Labkes Purwakarta" }] }),
});

function Baris({ label, nilai }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-[12px] font-semibold text-foreground">{nilai || "—"}</p>
    </div>
  );
}

function KartuAlatPage() {
  const { instrumentId } = useParams({ from: "/_authed/alat/$instrumentId" });
  const { user } = useAuth();
  const boleh = canInputQc(user);

  const [alat, setAlat] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fotoUrl, setFotoUrl] = useState("");
  const [openAlat, setOpenAlat] = useState(false);
  const [openLog, setOpenLog] = useState(false);
  const [editLog, setEditLog] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [rec, log] = await Promise.all([
        base44.entities.Instrument.get(instrumentId).catch(() => null),
        daftarAktif(
          "InstrumentLog",
          { instrument_id: instrumentId },
          { sort: "-tanggal", limit: 1000 }
        ),
      ]);
      setAlat(rec);
      setLogs(log);
    } finally {
      setLoading(false);
    }
  }, [instrumentId]);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    if (!alat?.foto) {
      setFotoUrl("");
      return;
    }
    let hidup = true;
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: alat.foto })
      .then((r) => {
        if (hidup) setFotoUrl(r.signed_url);
      })
      .catch(() => {
        if (hidup) setFotoUrl("");
      });
    return () => {
      hidup = false;
    };
  }, [alat?.foto]);

  const jadwal = useMemo(() => jadwalPerAlat(logs).get(instrumentId), [logs, instrumentId]);
  const sisa = sisaHari(jadwal?.jadwal);
  const bermasalah = alat ? alatBermasalah(alat, jadwal?.jadwal) : false;

  if (loading) return <p className="text-[13px] text-muted-foreground">Memuat kartu alat…</p>;
  if (!alat) {
    return (
      <div>
        <Link to="/alat" className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Daftar alat
        </Link>
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Alat tidak ditemukan atau sudah ditandai terhapus.
        </p>
      </div>
    );
  }

  const status = metaStatusAlat(alat.status);

  return (
    <div>
      <Link to="/alat" className="mb-2 inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" />
        Daftar alat
      </Link>

      <PageHeader
        title={alat.nama_alat}
        description={[alat.merek, alat.tipe, alat.no_seri].filter(Boolean).join(" · ") || "Kartu alat"}
        actions={
          <>
            {boleh ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => {
                  setEditLog(null);
                  setOpenLog(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Catat riwayat
              </Button>
            ) : null}
            {boleh ? (
              <Button size="sm" className="h-8 text-[12px]" onClick={() => setOpenAlat(true)}>
                Ubah data
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        {jadwal ? (
          <span
            className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
              sisa !== null && sisa < 0
                ? "border-red-200 bg-red-100 text-red-700"
                : sisa !== null && sisa <= 30
                  ? "border-yellow-300 bg-yellow-100 text-yellow-800"
                  : "border-slate-200 bg-slate-100 text-slate-600"
            }`}
          >
            Jadwal berikutnya {formatTanggal(jadwal.jadwal)} · {teksJadwal(sisa)}
          </span>
        ) : null}
        {bermasalah ? (
          <span className="rounded border border-red-200 bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
            Perlu tindakan
          </span>
        ) : null}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Identitas alat" description="MFK 4.1 — inventaris dan identifikasi alat">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Baris label="Merek" nilai={alat.merek} />
            <Baris label="Tipe / model" nilai={alat.tipe} />
            <Baris label="Nomor seri" nilai={alat.no_seri} />
            <Baris label="Vendor" nilai={alat.perusahaan_vendor} />
            <Baris label="Kontak vendor" nilai={alat.kontak_vendor_teknisi} />
            <Baris label="Penanggung jawab" nilai={alat.penanggung_jawab_email} />
            <Baris label="Lokasi" nilai={alat.lokasi} />
            <Baris label="Bagian" nilai={alat.bagian} />
            <Baris label="Diterima" nilai={formatTanggal(alat.tgl_diterima)} />
            <Baris label="Mulai dipakai" nilai={formatTanggal(alat.tgl_mulai_pakai)} />
            <Baris label="Berhenti" nilai={formatTanggal(alat.tgl_berhenti)} />
          </div>
        </Panel>

        <Panel title="Foto alat" description="Disimpan privat di dalam aplikasi">
          {fotoUrl ? (
            <img
              src={fotoUrl}
              alt={`Foto ${alat.nama_alat}`}
              className="max-h-56 w-full rounded border border-border object-contain"
            />
          ) : (
            <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[12px] text-muted-foreground">
              Belum ada foto
            </p>
          )}
        </Panel>
      </div>

      <div className="mt-3">
        <Panel
          title="Riwayat alat"
          description="Uji fungsi, pemeliharaan, kalibrasi, perbaikan, dan validasi"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1 font-semibold">Tanggal</th>
                  <th className="px-2 py-1 font-semibold">Jenis</th>
                  <th className="px-2 py-1 font-semibold">Uraian</th>
                  <th className="px-2 py-1 font-semibold">Hasil</th>
                  <th className="px-2 py-1 font-semibold">Petugas</th>
                  <th className="px-2 py-1 font-semibold">Sertifikat</th>
                  <th className="px-2 py-1 font-semibold">Jadwal</th>
                  {boleh ? <th className="w-16 px-2 py-1" /> : null}
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-2 py-4 text-center text-muted-foreground">
                      Belum ada riwayat untuk alat ini
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => {
                    const j = metaJenisLog(l.jenis);
                    return (
                      <tr key={l.id} className="border-b border-border align-top last:border-0">
                        <td className="px-2 py-1.5 tnum">{formatTanggal(l.tanggal)}</td>
                        <td className="px-2 py-1.5">
                          <StatusBadge tone={j.tone}>{j.label}</StatusBadge>
                        </td>
                        <td className="max-w-[260px] px-2 py-1.5">
                          <p className="whitespace-pre-wrap">{l.uraian || "—"}</p>
                        </td>
                        <td className="px-2 py-1.5">
                          <StatusBadge tone={l.hasil === "tidak_baik" ? "red" : "green"}>
                            {l.hasil === "tidak_baik" ? "Tidak baik" : "Baik"}
                          </StatusBadge>
                        </td>
                        <td className="px-2 py-1.5">
                          <p className="truncate">{l.petugas_email || "—"}</p>
                          {l.pihak_luar ? (
                            <p className="text-[11px] text-muted-foreground">
                              {l.pihak_luar}
                              {l.pihak_luar_kontak ? ` · ${l.pihak_luar_kontak}` : ""}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5">
                          <BukaBerkas value={l.sertifikat} nama={l.sertifikat_nama} />
                        </td>
                        <td className="px-2 py-1.5 tnum">
                          {l.jadwal_berikutnya ? formatTanggal(l.jadwal_berikutnya) : "—"}
                        </td>
                        {boleh ? (
                          <td className="px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditLog(l);
                                setOpenLog(true);
                              }}
                              className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted"
                            >
                              Ubah
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <InstrumentSheet
        open={openAlat}
        onOpenChange={setOpenAlat}
        alat={alat}
        onSaved={muat}
      />
      <InstrumentLogSheet
        open={openLog}
        onOpenChange={setOpenLog}
        alat={alat}
        log={editLog}
        onSaved={muat}
      />
    </div>
  );
}