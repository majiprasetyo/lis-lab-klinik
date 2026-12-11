import { StatusBadge } from "@/components/common/StatusBadge";
import { BukaBerkas } from "@/components/staff/BerkasField";
import { formatTanggal } from "@/lib/format";
import { labelAsalPerujuk } from "@/lib/konsul";

function Baris({ label, value }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-semibold text-foreground">{value || "—"}</p>
    </div>
  );
}

/** Ringkasan surat pengantar pada detail order jalur pengantar. */
export function SuratPengantarCard({ order }) {
  if (order.sumber_permintaan !== "pengantar_luar") return null;
  return (
    <div className="mt-3 rounded border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Surat pengantar
        </p>
        {order.pengantar_klarifikasi ? (
          <StatusBadge tone="yellow">Perlu klarifikasi</StatusBadge>
        ) : null}
      </div>
      <div className="grid gap-2 px-3 py-2 text-[12px] sm:grid-cols-2 lg:grid-cols-4">
        <Baris label="Asal perujuk" value={labelAsalPerujuk(order.asal_perujuk)} />
        <Baris label="Faskes perujuk" value={order.nama_faskes_perujuk} />
        <Baris label="Dokter pengirim" value={order.dokter_pengirim} />
        <Baris label="No. surat" value={order.nomor_surat} />
        <Baris label="Tanggal surat" value={formatTanggal(order.tanggal_surat)} />
        {order.surat_pengantar ? (
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Berkas</p>
            <BukaBerkas value={order.surat_pengantar} nama={order.surat_pengantar_nama} />
          </div>
        ) : null}
        {order.pengantar_klarifikasi && order.catatan_klarifikasi ? (
          <div className="sm:col-span-2">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Catatan klarifikasi
            </p>
            <p className="font-semibold text-foreground">{order.catatan_klarifikasi}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}