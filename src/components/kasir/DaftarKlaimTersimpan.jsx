import { rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { StatusBadge } from "@/components/common/StatusBadge";

const META = {
  draf: { label: "Draf", tone: "gray" },
  diajukan: { label: "Diajukan", tone: "yellow" },
  dibayar: { label: "Dibayar", tone: "green" },
};

/** Daftar snapshot rekap klaim BPJS yang sudah disimpan. */
export function DaftarKlaimTersimpan({ daftar = [], onUbah, onCetak }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[820px] text-[12px]">
        <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Periode</th>
            <th className="px-3 py-2">Jenis layanan</th>
            <th className="px-3 py-2 text-right">Pasien</th>
            <th className="px-3 py-2 text-right">Pemeriksaan</th>
            <th className="px-3 py-2 text-right">Total klaim</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">No. FPK</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {daftar.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                Belum ada rekap klaim yang disimpan.
              </td>
            </tr>
          ) : (
            daftar.map((k) => {
              const meta = META[k.status] || META.draf;
              return (
                <tr key={k.id} className="border-t border-border">
                  <td className="tnum px-3 py-1.5 font-semibold">{k.periode}</td>
                  <td className="px-3 py-1.5">
                    {LABEL_LAYANAN_BPJS[k.jenis_layanan] || "Semua layanan"}
                  </td>
                  <td className="tnum px-3 py-1.5 text-right">{k.jumlah_pasien || 0}</td>
                  <td className="tnum px-3 py-1.5 text-right">{k.jumlah_pemeriksaan || 0}</td>
                  <td className="tnum px-3 py-1.5 text-right">{rupiah(k.total)}</td>
                  <td className="px-3 py-1.5">
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                  </td>
                  <td className="tnum px-3 py-1.5">{k.nomor_fpk || "—"}</td>
                  <td className="px-3 py-1.5 text-right">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onCetak(k)}
                        className="rounded border border-border bg-white px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-accent"
                      >
                        Cetak dokumen
                      </button>
                      <button
                        type="button"
                        onClick={() => onUbah(k)}
                        className="rounded border border-border bg-white px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-accent"
                      >
                        Ubah
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}