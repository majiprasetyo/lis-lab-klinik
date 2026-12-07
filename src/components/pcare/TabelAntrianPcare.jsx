import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal, rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { metaStatusPcare } from "@/lib/pcare-bridging";

/** Tabel antrian bridging PCare dengan pilihan baris dan aksi kirim. */
export function TabelAntrianPcare({
  rows = [],
  terpilih,
  onToggle,
  onToggleAll,
  onKirim,
  onManual,
  onProgres,
  loading = false,
  mengirim = false,
}) {
  const bisaPilih = rows.filter((r) => r.tervalidasi);
  const semuaTerpilih = bisaPilih.length > 0 && bisaPilih.every((r) => terpilih.has(r.id));

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[1180px] text-[12px]">
        <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-2 py-2">
              <input
                type="checkbox"
                checked={semuaTerpilih}
                onChange={onToggleAll}
                aria-label="Pilih semua order yang dapat dikirim"
              />
            </th>
            <th className="px-2 py-2">Tanggal</th>
            <th className="px-2 py-2">No. lab</th>
            <th className="px-2 py-2">Nama pasien</th>
            <th className="px-2 py-2">No. kartu</th>
            <th className="px-2 py-2">Layanan</th>
            <th className="px-2 py-2 text-right">Tes</th>
            <th className="px-2 py-2 text-right">Tarif BPJS</th>
            <th className="px-2 py-2">Status PCare</th>
            <th className="px-2 py-2">No. kunjungan</th>
            <th className="px-2 py-2">Pesan</th>
            <th className="px-2 py-2">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={12} className="px-3 py-8 text-center text-muted-foreground">
                Memuat antrian…
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={12} className="px-3 py-8 text-center text-muted-foreground">
                Tidak ada order BPJS pada filter ini.
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const meta = metaStatusPcare(r.status);
              const abu = !r.tervalidasi;
              return (
                <tr
                  key={r.id}
                  className={`border-t border-border align-top ${abu ? "bg-slate-50 text-slate-400" : ""}`}
                >
                  <td className="px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={terpilih.has(r.id)}
                      disabled={abu}
                      onChange={() => onToggle(r.id)}
                      aria-label={`Pilih order ${r.no_lab}`}
                    />
                  </td>
                  <td className="tnum px-2 py-1.5">{formatTanggal(r.tgl_order)}</td>
                  <td className="tnum px-2 py-1.5 font-semibold">{r.no_lab}</td>
                  <td className="px-2 py-1.5 font-semibold">{r.nama_pasien}</td>
                  <td className="tnum px-2 py-1.5">{r.no_kartu_bpjs || "—"}</td>
                  <td className="px-2 py-1.5">
                    {LABEL_LAYANAN_BPJS[r.jenis_layanan_bpjs] || "—"}
                  </td>
                  <td className="tnum px-2 py-1.5 text-right">{r.jumlah_tes}</td>
                  <td className="tnum px-2 py-1.5 text-right">{rupiah(r.total)}</td>
                  <td className="px-2 py-1.5">
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    {abu ? (
                      <span className="mt-0.5 block text-[10px] italic">Menunggu validasi</span>
                    ) : null}
                  </td>
                  <td className="tnum px-2 py-1.5">{r.no_kunjungan || "—"}</td>
                  <td className="px-2 py-1.5">
                    {r.pesan_error ? (
                      <button
                        type="button"
                        onClick={() => onProgres(r)}
                        title={r.pesan_error}
                        className="block max-w-[170px] truncate text-left text-[11px] text-red-700 underline decoration-dotted"
                      >
                        {r.pesan_error}
                      </button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    {abu ? (
                      <span className="text-[11px] italic">Belum dapat dikirim</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          className="h-6 px-2 text-[10px]"
                          disabled={mengirim}
                          onClick={() => onKirim(r)}
                        >
                          {["belum_dikirim", "tidak_perlu"].includes(r.status)
                            ? "Kirim"
                            : "Kirim ulang"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => onManual(r)}
                        >
                          Tandai manual
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => onProgres(r)}
                        >
                          Progres
                        </Button>
                      </div>
                    )}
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