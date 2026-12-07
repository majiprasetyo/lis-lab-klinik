import { formatTanggal, rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { StatusBadge } from "@/components/common/StatusBadge";
import { metaStatusPcare } from "@/lib/pcare-bridging";

/** Tabel rincian klaim: satu baris per pemeriksaan, baris melebihi frekuensi dikuningkan. */
export function RekapKlaimTabel({ baris = [] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[1040px] text-[12px]">
        <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-2 py-2">No</th>
            <th className="px-2 py-2">Tanggal</th>
            <th className="px-2 py-2">No. lab</th>
            <th className="px-2 py-2">Nama pasien</th>
            <th className="px-2 py-2">No. kartu BPJS</th>
            <th className="px-2 py-2">NIK</th>
            <th className="px-2 py-2">Layanan</th>
            <th className="px-2 py-2">Nama tes</th>
            <th className="px-2 py-2 text-right">Tarif BPJS</th>
            <th className="px-2 py-2">Status frekuensi</th>
            <th className="px-2 py-2">Status PCare</th>
            <th className="px-2 py-2">No. kunjungan</th>
          </tr>
        </thead>
        <tbody>
          {baris.length === 0 ? (
            <tr>
              <td colSpan={12} className="px-3 py-8 text-center text-muted-foreground">
                Tidak ada pemeriksaan BPJS pada periode ini.
              </td>
            </tr>
          ) : (
            baris.map((b) => {
              const lebih = b.status_frekuensi === "lebih";
              return (
                <tr
                  key={`${b.order_id}-${b.test_kode}-${b.no}`}
                  className={`border-t border-border align-top ${lebih ? "bg-yellow-50" : ""}`}
                >
                  <td className="tnum px-2 py-1.5">{b.no}</td>
                  <td className="tnum px-2 py-1.5">{formatTanggal(b.tanggal)}</td>
                  <td className="tnum px-2 py-1.5">{b.no_lab}</td>
                  <td className="px-2 py-1.5 font-semibold">{b.nama_pasien}</td>
                  <td className="tnum px-2 py-1.5">{b.no_kartu_bpjs || "—"}</td>
                  <td className="tnum px-2 py-1.5">{b.nik || "—"}</td>
                  <td className="px-2 py-1.5">{LABEL_LAYANAN_BPJS[b.jenis_layanan] || "—"}</td>
                  <td className="px-2 py-1.5">{b.test_nama}</td>
                  <td className="tnum px-2 py-1.5 text-right">{rupiah(b.tarif)}</td>
                  <td className="px-2 py-1.5">
                    {lebih ? (
                      <StatusBadge tone="yellow">Melebihi frekuensi</StatusBadge>
                    ) : (
                      <StatusBadge tone="green">OK</StatusBadge>
                    )}
                    {lebih && b.alasan ? (
                      <span className="mt-0.5 block text-[10px] leading-snug text-yellow-800">
                        {b.alasan}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2 py-1.5">
                    <StatusBadge tone={metaStatusPcare(b.pcare_status).tone}>
                      {metaStatusPcare(b.pcare_status).label}
                    </StatusBadge>
                  </td>
                  <td className="tnum px-2 py-1.5">{b.pcare_no_kunjungan || "—"}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}