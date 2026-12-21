import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal } from "@/lib/format";
import { labelPrioritas } from "@/lib/order-meta";
import { namaBersapaan } from "@/lib/pasien";
import { metaStatusPcare } from "@/lib/pcare-bridging";

function InfoCard({ title, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-card shadow-sm">
      <p className="border-b border-slate-200 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="space-y-1 px-3.5 py-2.5 text-[12px]">{children}</div>
    </div>
  );
}

function Baris({ label, value }) {
  return (
    <div className="flex gap-2">
      <span className="w-[74px] shrink-0 text-[11px] text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 flex-1 font-medium text-foreground">
        {value || "—"}
      </span>
    </div>
  );
}

export function OrderInfoCards({ order }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <InfoCard title="Pasien">
        <p className="tnum text-[13px] font-bold">{order.no_rm}</p>
        <p className="text-[13px] font-semibold">{namaBersapaan(order)}</p>
        <Baris label="Lahir" value={formatTanggal(order.tgl_lahir)} />
        <Baris label="Usia" value={order.usia_teks} />
        <Baris
          label="Kelamin"
          value={order.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}
        />
      </InfoCard>

      <InfoCard title="Data klinis">
        <Baris label="Diagnosis" value={order.diagnosis_klinis} />
        <Baris
          label="ICD-10"
          value={
            order.diagnosis_icd10_kode ? (
              <span>
                <span className="tnum">{order.diagnosis_icd10_kode}</span>
                {order.diagnosis_icd10_display
                  ? ` — ${order.diagnosis_icd10_display}`
                  : ""}
              </span>
            ) : (
              <span className="text-red-700">Belum diisi</span>
            )
          }
        />
        {order.diagnosis_disetujui_oleh ? (
          <Baris label="Disetujui" value={order.diagnosis_disetujui_oleh} />
        ) : null}
        <Baris label="Obat" value={order.obat_dikonsumsi} />
        <Baris label="Lama obat" value={order.lama_konsumsi_obat} />
        <Baris label="Catatan" value={order.info_tambahan} />
      </InfoCard>

      <InfoCard title="Pengirim & sampel">
        <Baris label="Pengirim" value={order.pengirim_nama} />
        <Baris
          label="Telepon"
          value={
            <span className="tnum font-bold">
              {order.pengirim_telp}
              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                (lapor nilai kritis)
              </span>
            </span>
          }
        />
        <Baris label="Asal" value={order.asal_ruang} />
        <Baris label="Lokasi" value={order.lokasi_pengambilan} />
        <div className="flex items-center gap-2 pt-0.5">
          <span className="w-[74px] shrink-0 text-[11px] text-muted-foreground">
            Prioritas
          </span>
          <StatusBadge tone={order.prioritas === "cito" ? "red" : "gray"}>
            {labelPrioritas(order.prioritas)}
          </StatusBadge>
        </div>
        {order.penjamin === "fktp_mitra" ? (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="w-[74px] shrink-0 text-[11px] text-muted-foreground">
              FKTP mitra
            </span>
            <span className="text-[12px]">
              {order.fktp_mitra_nama || "—"}
              {order.no_rujukan ? ` · rujukan ${order.no_rujukan}` : ""}
            </span>
          </div>
        ) : null}
        {order.penjamin === "bpjs" ? (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="w-[74px] shrink-0 text-[11px] text-muted-foreground">
              PCare
            </span>
            <StatusBadge tone={metaStatusPcare(order.pcare_status).tone}>
              {metaStatusPcare(order.pcare_status).label}
            </StatusBadge>
            {order.pcare_no_kunjungan ? (
              <span className="tnum text-[10px] text-muted-foreground">
                {order.pcare_no_kunjungan}
              </span>
            ) : null}
          </div>
        ) : null}
      </InfoCard>
    </div>
  );
}
