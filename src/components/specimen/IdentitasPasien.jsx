import { formatTanggal } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";

function Kotak({ label, nilai, mono }) {
  return (
    <div className="rounded border border-border bg-white px-2 py-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={mono ? "tnum text-[14px] font-bold" : "text-[13px] font-semibold"}>
        {nilai || "—"}
      </p>
    </div>
  );
}

/** Identitas pasien besar-besar untuk pencocokan sebelum sampling / penerimaan. */
export function IdentitasPasien({ order, patient }) {
  return (
    <div className="rounded border-2 border-primary/30 bg-primary/5 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
        Cocokkan langsung dengan pasien
      </p>
      <p className="mt-0.5 text-2xl font-bold leading-tight text-foreground">
        {order?.nama_pasien || "—"}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Kotak
          label="Tanggal lahir"
          nilai={`${formatTanggal(order?.tgl_lahir)} · ${order?.usia_teks || usiaTeks(order?.tgl_lahir)}`}
        />
        <Kotak label="No. rekam medis" nilai={order?.no_rm} mono />
        <Kotak label="NIK" nilai={patient?.nik} mono />
        <Kotak label="No. registrasi" nilai={order?.no_lab} mono />
      </div>
    </div>
  );
}