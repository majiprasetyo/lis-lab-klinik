import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, FileText, Loader2, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import { rekapAkreditasiFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { unduhExcelBagian } from "@/lib/unduh";
import { unduhTabelPdf } from "@/lib/mutu-pdf";
import { KELOMPOK_AKREDITASI, standarDari } from "@/lib/mutu";
import { hariIniJakarta } from "@/lib/format";

export const Route = createFileRoute("/_authed/bukti-akreditasi")({
  component: BuktiAkreditasiPage,
  head: () => ({ meta: [{ title: "Bukti Akreditasi · LIS Labkes Purwakarta" }] }),
});

function BuktiAkreditasiPage() {
  const rekap = useServerFn(rekapAkreditasiFn);
  const hari = hariIniJakarta();

  const [kelompok, setKelompok] = useState("SKP");
  const [standarKode, setStandarKode] = useState("SKP 1");
  const [from, setFrom] = useState(`${hari.slice(0, 7)}-01`);
  const [to, setTo] = useState(hari);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [kop, setKop] = useState(null);

  useEffect(() => {
    daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 })
      .then((rows) => setKop(rows[0] || null))
      .catch(() => setKop(null));
  }, []);

  const daftarStandar = standarDari(kelompok);
  const standar = daftarStandar.find((s) => s.kode === standarKode) || daftarStandar[0] || null;

  function gantiKelompok(kode) {
    setKelompok(kode);
    const pertama = standarDari(kode)[0];
    setStandarKode(pertama?.kode || "");
    setData(null);
  }

  const tampilkan = useCallback(async () => {
    if (!standar) return;
    setLoading(true);
    try {
      const res = await rekap({ data: { modul: standar.modul, from, to } });
      setData(res);
    } catch (err) {
      toast.error(err?.message || "Gagal menyusun rekap bukti");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [rekap, standar, from, to]);

  function unduhExcel() {
    if (!data || !standar) return;
    unduhExcelBagian(
      `bukti-${standar.kode.replace(/\s+/g, "-")}-${from}_${to}`,
      `${standar.kode} — ${standar.nama} (periode ${from} s/d ${to})`,
      data.bagian
    );
  }

  function unduhPdf() {
    if (!data || !standar) return;
    unduhTabelPdf({
      kop,
      judul: `Bukti ${standar.kode}`,
      subjudul: `${standar.nama} · periode ${from} s/d ${to}`,
      bagian: data.bagian,
      file: `bukti-${standar.kode.replace(/\s+/g, "-")}-${from}`,
    });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bukti Akreditasi"
        description="Rekap data pendukung setiap standar akreditasi laboratorium kesehatan"
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!data}
              onClick={unduhExcel}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!data}
              onClick={unduhPdf}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF berkop
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded border border-border bg-card p-3">
        <Field label="Kelompok standar" className="w-[220px]">
          <Select value={kelompok} onChange={(e) => gantiKelompok(e.target.value)}>
            {KELOMPOK_AKREDITASI.map((k) => (
              <option key={k.kode} value={k.kode}>
                {k.kode} — {k.nama}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Standar" className="w-[280px]">
          <Select
            value={standar?.kode || ""}
            onChange={(e) => {
              setStandarKode(e.target.value);
              setData(null);
            }}
          >
            {daftarStandar.map((s) => (
              <option key={s.kode} value={s.kode}>
                {s.kode} — {s.nama}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dari tanggal" className="w-[150px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai tanggal" className="w-[150px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Button size="sm" className="h-9 gap-1.5" onClick={tampilkan} disabled={loading}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Tampilkan bukti
        </Button>
      </div>

      {!data ? (
        <p className="rounded border border-border bg-card p-6 text-center text-[12px] text-muted-foreground">
          Pilih standar dan periode, lalu tekan “Tampilkan bukti” untuk menyusun rekap data.
        </p>
      ) : (
        <div className="space-y-3">
          {data.bagian.map((b) => (
            <Panel
              key={b.judul}
              title={b.judul}
              description={`${b.baris.length} baris data`}
            >
              {!b.baris.length ? (
                <p className="py-4 text-center text-[12px] text-muted-foreground">
                  Tidak ada data pada periode ini.
                </p>
              ) : (
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full text-[11px]">
                    <thead className="sticky top-0 bg-muted/80">
                      <tr className="text-left uppercase tracking-wide text-muted-foreground">
                        {b.kolom.map((k) => (
                          <th key={k.key} className="whitespace-nowrap px-2 py-1.5 font-semibold">
                            {k.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.baris.map((row, i) => (
                        <tr key={i} className="border-b border-border/60">
                          {b.kolom.map((k) => (
                            <td key={k.key} className="px-2 py-1.5 align-top">
                              {row[k.key] === null || row[k.key] === undefined || row[k.key] === ""
                                ? "—"
                                : String(row[k.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}