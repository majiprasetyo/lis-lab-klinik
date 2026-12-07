import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, Loader2, ScanLine, XCircle } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { IdentitasPasien } from "@/components/specimen/IdentitasPasien";
import { RingkasOrder } from "@/components/specimen/RingkasOrder";
import { TerimaDialog } from "@/components/specimen/TerimaDialog";
import { TolakDialog } from "@/components/specimen/TolakDialog";
import { RekapSpesimen } from "@/components/specimen/RekapSpesimen";
import { DaftarBuang } from "@/components/specimen/DaftarBuang";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canHandleSpecimen } from "@/lib/roles";
import { metaSpesimen } from "@/lib/spesimen";
import { cariOrderDariKode } from "@/lib/spesimen-scan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/penerimaan")({
  component: PenerimaanPage,
  head: () => ({ meta: [{ title: "Penerimaan Spesimen · LIS Labkes Purwakarta" }] }),
});

function PenerimaanPage() {
  const { user } = useAuth();
  const boleh = canHandleSpecimen(user);

  const [kode, setKode] = useState("");
  const [cari, setCari] = useState(false);
  const [pesan, setPesan] = useState("");
  const [hasil, setHasil] = useState(null);
  const [dialogTerima, setDialogTerima] = useState(null);
  const [dialogTolak, setDialogTolak] = useState(null);

  async function cariKode(e) {
    e.preventDefault();
    if (!kode.trim()) return;
    setCari(true);
    setPesan("");
    try {
      const res = await cariOrderDariKode(kode);
      if (!res) {
        setHasil(null);
        setPesan(`Barcode / no. lab "${kode.trim()}" tidak ditemukan.`);
        return;
      }
      setHasil(res);
    } catch (err) {
      toast.error(err?.message || "Gagal mencari order");
    } finally {
      setCari(false);
    }
  }

  async function muatUlang() {
    if (!hasil) return;
    const res = await cariOrderDariKode(hasil.order.no_lab);
    if (res) setHasil(res);
  }

  const bisaDiproses = hasil
    ? hasil.specimens.filter((s) => s.status === "sudah_diambil")
    : [];

  return (
    <div>
      <PageHeader
        title="Penerimaan Spesimen"
        description="Pindai barcode spesimen, periksa identitas dan kondisi, lalu terima atau tolak"
      />

      <form
        onSubmit={cariKode}
        className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2"
      >
        <Field label="Barcode / no. lab" className="min-w-[240px] flex-1">
          <Input
            autoFocus
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder="Pindai atau ketik LK-261130-0001-DAR"
            className="h-11 font-mono text-[15px] uppercase"
          />
        </Field>
        <Button type="submit" className="h-11 gap-1.5" disabled={cari}>
          {cari ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          Cari order
        </Button>
      </form>

      {pesan ? (
        <p className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
          {pesan}
        </p>
      ) : null}

      {hasil ? (
        <div className="mb-3 space-y-3">
          <IdentitasPasien order={hasil.order} patient={hasil.patient} />
          <RingkasOrder order={hasil.order} />

          <Panel
            title={`Spesimen order · ${hasil.specimens.length}`}
            description={
              bisaDiproses.length
                ? `${bisaDiproses.length} spesimen siap diterima`
                : "Tidak ada spesimen yang siap diterima — lakukan sampling lebih dulu"
            }
          >
            {!hasil.specimens.length ? (
              <p className="text-[12px] text-muted-foreground">
                Order ini belum memiliki spesimen.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {hasil.specimens.map((sp) => {
                  const m = metaSpesimen(sp.status);
                  const siap = sp.status === "sudah_diambil";
                  return (
                    <li
                      key={sp.id}
                      className={cn(
                        "rounded border px-2 py-1.5",
                        hasil.fokus?.id === sp.id ? "border-primary bg-accent/40" : "border-border"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tnum text-[12px] font-semibold">{sp.barcode}</span>
                        <span className="text-[12px]">{sp.jenis_spesimen}</span>
                        <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                        {sp.volume ? (
                          <span className="text-[11px] text-muted-foreground">{sp.volume}</span>
                        ) : null}
                        {boleh ? (
                          <div className="ml-auto flex items-center gap-1">
                            <Button
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px]"
                              disabled={!siap}
                              onClick={() => setDialogTerima(sp)}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Terima
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px] text-red-700"
                              disabled={!siap}
                              onClick={() => setDialogTolak(sp)}
                            >
                              <XCircle className="h-3 w-3" />
                              Tolak
                            </Button>
                          </div>
                        ) : null}
                      </div>
                      {sp.waktu_ambil ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Diambil oleh {sp.pengambil_email || "—"}
                          {sp.lokasi_ambil ? ` · ${sp.lokasi_ambil}` : ""}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Belum diambil — tidak dapat diterima sebelum sampling.
                        </p>
                      )}
                      {sp.alasan_tolak ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                          Ditolak: {sp.alasan_tolak}
                          {sp.catatan_tolak ? ` — ${sp.catatan_tolak}` : ""}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      <div className="space-y-3">
        <RekapSpesimen />
        <DaftarBuang onChanged={muatUlang} />
      </div>

      <TerimaDialog
        open={!!dialogTerima}
        onOpenChange={(v) => !v && setDialogTerima(null)}
        specimen={dialogTerima}
        onSaved={muatUlang}
      />
      <TolakDialog
        open={!!dialogTolak}
        onOpenChange={(v) => !v && setDialogTolak(null)}
        specimen={dialogTolak}
        onSaved={muatUlang}
      />
    </div>
  );
}