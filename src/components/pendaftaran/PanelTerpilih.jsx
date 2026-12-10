import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rupiah } from "@/lib/format";
import { jumlahLabel } from "@/lib/spesimen";

/** Daftar pemeriksaan terpilih: kolom kanan (desktop) / bar bawah (layar sempit). */
export function PanelTerpilih({
  tes = [],
  paketDipilih = {},
  dariPaket,
  penjamin = "umum",
  biaya,
  cakupan = null,
  onHapusTes,
  onHapusPaket,
  onKosongkan,
}) {
  const [buka, setBuka] = useState(false);

  const paketAktif = useMemo(() => Object.values(paketDipilih), [paketDipilih]);
  const satuan = useMemo(
    () => tes.filter((t) => !dariPaket?.has?.(t.kode)),
    [tes, dariPaket]
  );

  const spesimen = useMemo(() => {
    const map = new Map();
    tes.forEach((t) => {
      const sp = t.jenis_spesimen || "Lainnya";
      map.set(sp, (map.get(sp) || 0) + 1);
    });
    return [...map.entries()];
  }, [tes]);

  const totalBpjs = useMemo(
    () => tes.reduce((n, t) => n + (Number(t.tarif_bpjs) || 0), 0),
    [tes]
  );
  const total = penjamin === "bpjs" ? totalBpjs : Number(biaya?.total) || 0;

  const isi = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Terpilih · {tes.length} tes
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-[11px]"
          onClick={onKosongkan}
          disabled={!tes.length}
        >
          Kosongkan
        </Button>
      </div>

      {!tes.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[11px] text-muted-foreground">
          Belum ada pemeriksaan dipilih.
        </p>
      ) : (
        <div className="space-y-2">
          {paketAktif.length ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Paket
              </p>
              <ul className="space-y-1">
                {paketAktif.map((p) => {
                  const kunci = p.kode || p.id;
                  const kodePaket = Array.isArray(p.test_kode) ? p.test_kode : [];
                  const isiPaket = tes.filter((t) => kodePaket.includes(t.kode));
                  return (
                    <li
                      key={kunci}
                      className="rounded border border-sky-200 bg-sky-50 px-1.5 py-1"
                    >
                      <div className="flex items-start gap-1">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold text-sky-900">
                            {p.nama}
                          </p>
                          <p className="tnum text-[10px] text-sky-800">
                            {isiPaket.length} tes · Rp {rupiah(p.tarif)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onHapusPaket(p)}
                          aria-label={`Hapus paket ${p.nama}`}
                          className="rounded p-0.5 text-sky-800 hover:bg-sky-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-sky-900/80">
                        {isiPaket.map((t) => t.nama).join(", ")}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {satuan.length ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Satuan
              </p>
              <ul className="space-y-1">
                {satuan.map((t) => (
                  <li key={t.kode} className="flex items-center gap-1">
                    <span className="min-w-0 flex-1 truncate text-[11px]">{t.nama}</span>
                    <span className="tnum shrink-0 text-[10px] text-muted-foreground">
                      Rp {rupiah(penjamin === "bpjs" ? t.tarif_bpjs : t.tarif)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onHapusTes(t)}
                      aria-label={`Hapus ${t.nama}`}
                      className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="border-t border-border pt-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Label spesimen
            </p>
            <p className="text-[11px] leading-snug text-foreground">
              {jumlahLabel(spesimen.map(([sp]) => sp))} label ·{" "}
              {spesimen.map(([sp, n]) => `${sp} (${n})`).join(" · ")}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-1.5">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {penjamin === "bpjs" ? "Total tarif BPJS" : "Total tarif"}
        </span>
        <span className="tnum text-[13px] font-bold">Rp {rupiah(total)}</span>
      </div>
      {penjamin === "fktp_mitra" && cakupan ? (
        <div className="tnum space-y-0.5 text-[11px]">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Ditagihkan ke FKTP</span>
            <span>Rp {rupiah(cakupan.totalFktp)}</span>
          </div>
          <div className="flex justify-between gap-2 font-semibold">
            <span>Dibayar pasien</span>
            <span>Rp {rupiah(cakupan.totalPasien)}</span>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="hidden rounded border border-border bg-card p-2.5 xl:block">{isi}</div>

      {/* Layar sempit: bar bawah yang bisa dibuka */}
      <div className="xl:hidden">
        {buka ? (
          <div className="fixed inset-x-0 bottom-11 z-40 max-h-[60vh] overflow-y-auto border-t border-border bg-card p-2.5 shadow-lg">
            {isi}
          </div>
        ) : null}
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-border bg-card px-3 py-2 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold">
              {tes.length} tes · {jumlahLabel(spesimen.map(([sp]) => sp))} label
            </p>
            <p className="tnum text-[11px] text-muted-foreground">
              Rp {rupiah(total)}
              {penjamin === "fktp_mitra" && cakupan
                ? ` · pasien Rp ${rupiah(cakupan.totalPasien)}`
                : ""}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-[11px]"
            onClick={() => setBuka((b) => !b)}
            aria-expanded={buka}
          >
            {buka ? (
              <>
                Tutup <ChevronDown className="h-3 w-3" />
              </>
            ) : (
              <>
                Lihat <ChevronUp className="h-3 w-3" />
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );
}