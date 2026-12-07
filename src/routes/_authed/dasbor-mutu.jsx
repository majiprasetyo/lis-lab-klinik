import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, FileText } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/common/Field";
import { KartuIndikator } from "@/components/mutu/KartuIndikator";
import { GrafikTren } from "@/components/mutu/GrafikTren";
import { dasborMutuFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { unduhExcel } from "@/lib/unduh";
import { unduhTabelPdf } from "@/lib/mutu-pdf";
import {
  JENIS_INDIKATOR,
  NAMA_BULAN,
  capaiTarget,
  labelPeriode,
  periodeTahun,
  periodeHariIni,
} from "@/lib/mutu";
import { angka } from "@/lib/format";

export const Route = createFileRoute("/_authed/dasbor-mutu")({
  component: DasborMutuPage,
  head: () => ({ meta: [{ title: "Dasbor Mutu · LIS Labkes Purwakarta" }] }),
});

const TRIWULAN = ["I", "II", "III", "IV"];

function DasborMutuPage() {
  const muatDasbor = useServerFn(dasborMutuFn);
  const tahunAwal = periodeHariIni().slice(0, 4);

  const [tahun, setTahun] = useState(tahunAwal);
  const [jenis, setJenis] = useState("semua");
  const [triwulan, setTriwulan] = useState(0);
  const [data, setData] = useState(null);
  const [kop, setKop] = useState(null);
  const [pilihId, setPilihId] = useState("");
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await muatDasbor({ data: { tahun } });
      setData(res);
      setPilihId((prev) => (res.indikator.some((i) => i.id === prev) ? prev : res.indikator[0]?.id || ""));
    } catch (err) {
      toast.error(err?.message || "Gagal memuat dasbor mutu");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [muatDasbor, tahun]);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 })
      .then((rows) => setKop(rows[0] || null))
      .catch(() => setKop(null));
  }, []);

  const indikator = useMemo(() => {
    const list = data?.indikator || [];
    return jenis === "semua" ? list : list.filter((i) => i.jenis === jenis);
  }, [data, jenis]);

  const periode = data?.periode || periodeTahun(tahun);
  const dipilih = (data?.indikator || []).find((i) => i.id === pilihId) || null;

  const bulanTriwulan = useMemo(
    () => [0, 1, 2].map((n) => periode[triwulan * 3 + n]).filter(Boolean),
    [periode, triwulan]
  );

  function nilaiPada(ind, p) {
    return (ind.nilai || []).find((v) => v.periode === p)?.nilai ?? null;
  }

  function unduhLaporanExcel() {
    const kolom = [
      "Kode",
      "Indikator",
      "Jenis",
      "Target (%)",
      ...periode.map((p) => NAMA_BULAN[Number(String(p).slice(5, 7)) - 1]),
    ];
    const baris = (data?.indikator || []).map((ind) => [
      ind.kode,
      ind.nama,
      ind.jenis,
      ind.target,
      ...periode.map((p) => nilaiPada(ind, p) ?? ""),
    ]);
    unduhExcel(`indikator-mutu-${tahun}`, `Indikator Mutu ${tahun}`, kolom, baris);
  }

  function unduhLaporanPdf() {
    const kolom = [
      { key: "nama", label: "Indikator" },
      { key: "target", label: "Target" },
      ...bulanTriwulan.map((p) => ({
        key: p,
        label: NAMA_BULAN[Number(String(p).slice(5, 7)) - 1],
      })),
      { key: "capaian", label: "Capaian" },
    ];
    const baris = (data?.indikator || []).map((ind) => {
      const terakhir = bulanTriwulan
        .map((p) => nilaiPada(ind, p))
        .filter((v) => v !== null && v !== undefined)
        .pop();
      const capai = capaiTarget(terakhir, ind.target, ind.arah);
      return {
        nama: ind.nama,
        target: `${ind.target}%`,
        ...Object.fromEntries(
          bulanTriwulan.map((p) => {
            const v = nilaiPada(ind, p);
            return [p, v === null || v === undefined ? "—" : `${v}%`];
          })
        ),
        capaian: capai === null ? "—" : capai ? "Tercapai" : "Tidak tercapai",
      };
    });

    unduhTabelPdf({
      kop,
      judul: "Laporan Indikator Mutu",
      subjudul: `Triwulan ${TRIWULAN[triwulan]} ${tahun}`,
      bagian: [{ judul: "Capaian indikator mutu", kolom, baris }],
      file: `laporan-indikator-mutu-${tahun}-tw${triwulan + 1}`,
    });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dasbor Mutu"
        description="Capaian indikator mutu laboratorium dibandingkan target dan tren 12 bulan"
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              onClick={unduhLaporanExcel}
              disabled={!data}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              onClick={unduhLaporanPdf}
              disabled={!data}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF triwulan
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded border border-border bg-card p-3">
        <Field label="Tahun" className="w-[110px]">
          <Select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            {Array.from({ length: 5 }, (_, i) => String(Number(tahunAwal) - i)).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis indikator" className="w-[180px]">
          <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="semua">Semua jenis</option>
            {JENIS_INDIKATOR.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Triwulan laporan" className="w-[130px]">
          <Select value={triwulan} onChange={(e) => setTriwulan(Number(e.target.value))}>
            {TRIWULAN.map((t, i) => (
              <option key={t} value={i}>
                Triwulan {t}
              </option>
            ))}
          </Select>
        </Field>
        <p className="ml-auto self-center text-[11px] text-muted-foreground">
          Laporan PDF memakai periode Triwulan {TRIWULAN[triwulan]} {tahun}
        </p>
      </div>

      {loading ? (
        <p className="rounded border border-border bg-card p-6 text-center text-[12px] text-muted-foreground">
          Memuat indikator mutu…
        </p>
      ) : !indikator.length ? (
        <p className="rounded border border-border bg-card p-6 text-center text-[12px] text-muted-foreground">
          Belum ada indikator mutu pada filter ini.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {indikator.map((ind) => (
            <KartuIndikator key={ind.id} indikator={ind} nilai={ind.nilai || []} />
          ))}
        </div>
      )}

      <Panel
        title="Tren capaian 12 bulan"
        description="Garis putus-putus merah adalah target indikator"
        actions={
          <Select
            className="h-8 w-[240px]"
            value={pilihId}
            onChange={(e) => setPilihId(e.target.value)}
          >
            {(data?.indikator || []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.kode} · {i.nama}
              </option>
            ))}
          </Select>
        }
      >
        {dipilih ? (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span>
                Target {dipilih.arah === "rendah_baik" ? "≤" : "≥"} {angka(dipilih.target, 2)}%
              </span>
              <span>·</span>
              <span>Frekuensi {dipilih.frekuensi}</span>
              <span>·</span>
              <span>Periode terakhir {labelPeriode(dipilih.nilai?.slice(-1)[0]?.periode)}</span>
            </div>
            <GrafikTren indikator={dipilih} periode={periode} nilai={dipilih.nilai || []} />
          </>
        ) : (
          <p className="py-8 text-center text-[12px] text-muted-foreground">
            Belum ada indikator untuk ditampilkan.
          </p>
        )}
      </Panel>
    </div>
  );
}