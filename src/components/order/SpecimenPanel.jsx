import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Printer, RotateCcw, Save } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { labelIdentitas, metaSpesimen, spesimenBerlabel } from "@/lib/spesimen";
import { ambilUlangFn, simpanPenyimpananFn } from "@/lib/server-fns";

function Baris({ label, nilai }) {
  return (
    <p className="text-[11px] text-muted-foreground">
      <span className="font-semibold text-foreground/70">{label}:</span> {nilai}
    </p>
  );
}

/** Daftar spesimen order: status, cetak label, ambil ulang, dan penyimpanan. */
export function SpecimenPanel({ specimens = [], canWrite, onChanged, onPrint }) {
  const ambilUlang = useServerFn(ambilUlangFn);
  const simpanLokasi = useServerFn(simpanPenyimpananFn);
  const [proses, setProses] = useState("");
  const [draft, setDraft] = useState({});

  useEffect(() => {
    setDraft(
      Object.fromEntries(
        specimens.map((s) => [
          s.id,
          { lokasi_simpan: s.lokasi_simpan || "", rencana_buang: s.rencana_buang || "" },
        ])
      )
    );
  }, [specimens]);

  function ubah(id, key, nilai) {
    setDraft((d) => ({ ...d, [id]: { ...(d[id] || {}), [key]: nilai } }));
  }

  async function ulang(sp) {
    setProses(sp.id);
    try {
      const res = await ambilUlang({ data: { id: sp.id } });
      toast.success(`Spesimen baru ${res.barcode} dibuat`);
      onChanged?.();
      onPrint?.([{ id: res.id, barcode: res.barcode, jenis_spesimen: sp.jenis_spesimen }]);
    } catch (err) {
      toast.error(err?.message || "Gagal ambil ulang spesimen");
    } finally {
      setProses("");
    }
  }

  async function simpan(sp) {
    const d = draft[sp.id] || {};
    if (!String(d.lokasi_simpan || "").trim()) {
      toast.error("Lokasi simpan wajib diisi");
      return;
    }
    if (!d.rencana_buang) {
      toast.error("Rencana buang wajib diisi");
      return;
    }
    setProses(sp.id);
    try {
      await simpanLokasi({
        data: {
          id: sp.id,
          lokasi_simpan: String(d.lokasi_simpan).trim(),
          rencana_buang: d.rencana_buang,
        },
      });
      toast.success("Penyimpanan spesimen tersimpan");
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan penyimpanan");
    } finally {
      setProses("");
    }
  }

  const bisaCetak = spesimenBerlabel(specimens);

  return (
    <Panel
      title={`Spesimen · ${specimens.length}`}
      description="Satu spesimen per jenis · barcode sama dengan isi label"
      actions={
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 text-[11px]"
          disabled={!bisaCetak.length}
          onClick={() => onPrint?.(bisaCetak)}
        >
          <Printer className="h-3.5 w-3.5" />
          Cetak label
        </Button>
      }
    >
      {!specimens.length ? (
        <p className="rounded border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
          Belum ada spesimen pada order ini.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {specimens.map((sp) => {
            const m = metaSpesimen(sp.status);
            const d = draft[sp.id] || {};
            return (
              <li key={sp.id} className="rounded border border-border px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tnum text-[12px] font-semibold">{sp.barcode}</span>
                  <span className="text-[12px]">{sp.jenis_spesimen}</span>
                  <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                  <div className="ml-auto flex items-center gap-1">
                    {sp.status !== "ditolak" && sp.status !== "dibuang" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-1.5 text-[11px]"
                        onClick={() => onPrint?.([sp])}
                      >
                        <Printer className="h-3 w-3" />
                        Label
                      </Button>
                    ) : null}
                    {canWrite && sp.status === "ditolak" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 px-1.5 text-[11px]"
                        disabled={proses === sp.id}
                        onClick={() => ulang(sp)}
                      >
                        {proses === sp.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Ambil ulang
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-1 space-y-0.5">
                  {sp.waktu_ambil ? (
                    <Baris
                      label="Sampling"
                      nilai={`${formatTanggalWaktu(sp.waktu_ambil)} · ${sp.pengambil_email || "—"}${
                        sp.lokasi_ambil ? ` · ${sp.lokasi_ambil}` : ""
                      }${sp.volume ? ` · ${sp.volume}` : ""}`}
                    />
                  ) : null}
                  {sp.waktu_terima ? (
                    <Baris
                      label="Diterima"
                      nilai={`${formatTanggalWaktu(sp.waktu_terima)} · ${
                        sp.penerima_email || "—"
                      } · kondisi ${sp.kondisi === "tidak_baik" ? "tidak baik" : "baik"}${
                        sp.catatan_kondisi ? ` (${sp.catatan_kondisi})` : ""
                      }`}
                    />
                  ) : null}
                  {sp.waktu_tolak ? (
                    <Baris
                      label="Ditolak"
                      nilai={`${formatTanggalWaktu(sp.waktu_tolak)} · ${sp.alasan_tolak || "—"}${
                        sp.catatan_tolak ? ` — ${sp.catatan_tolak}` : ""
                      }`}
                    />
                  ) : null}
                  {sp.waktu_buang ? (
                    <Baris
                      label="Dibuang"
                      nilai={`${formatTanggalWaktu(sp.waktu_buang)} · ${sp.pembuang_email || "—"}`}
                    />
                  ) : null}
                  {sp.identitas_dicek?.length ? (
                    <Baris
                      label="Identitas dicek"
                      nilai={sp.identitas_dicek.map(labelIdentitas).join(" · ")}
                    />
                  ) : null}
                </div>

                {canWrite && sp.status === "diterima" ? (
                  <div className="mt-1.5 flex flex-wrap items-end gap-1.5 rounded bg-muted/50 px-2 py-1.5">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Lokasi simpan
                      </span>
                      <QuickTextInput
                        kunci="spesimen.lokasi_simpan"
                        inputClassName="h-7 w-[170px] text-[12px]"
                        value={d.lokasi_simpan || ""}
                        onChange={(v) => ubah(sp.id, "lokasi_simpan", v)}
                        placeholder="Rak A / kulkas 2"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Rencana buang
                      </span>
                      <Input
                        type="date"
                        className="h-7 w-[140px] text-[12px]"
                        value={d.rencana_buang || ""}
                        onChange={(e) => ubah(sp.id, "rencana_buang", e.target.value)}
                      />
                    </label>
                    <Button
                      size="sm"
                      className="h-7 gap-1 px-2 text-[11px]"
                      disabled={proses === sp.id}
                      onClick={() => simpan(sp)}
                    >
                      {proses === sp.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      Simpan
                    </Button>
                    {sp.rencana_buang ? (
                      <span className="pb-1 text-[11px] text-muted-foreground">
                        Rencana {formatTanggal(sp.rencana_buang)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}