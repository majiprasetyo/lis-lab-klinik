import { CheckCircle2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggalWaktu } from "@/lib/format";
import { metaStatusPcare } from "@/lib/pcare-bridging";

function Baris({ label, isi }) {
  if (!isi) return null;
  const ok = isi.ok === true;
  return (
    <li className="flex items-start gap-1.5 rounded border border-border px-2 py-1.5">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold">{label}</p>
        {isi.pesan ? (
          <p className="text-[11px] text-muted-foreground">{isi.pesan}</p>
        ) : null}
        {isi.waktu ? (
          <p className="tnum text-[10px] text-muted-foreground">
            {formatTanggalWaktu(isi.waktu)}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** Progres pengiriman PCare per langkah untuk satu order. */
export function DialogProgresPcare({ order, open, onOpenChange }) {
  const progres = order?.pcare_progres || {};
  const items = progres.items && typeof progres.items === "object" ? progres.items : {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Progres pengiriman PCare</DialogTitle>
          <DialogDescription>
            {order?.no_lab} · {order?.nama_pasien}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={metaStatusPcare(order?.pcare_status).tone}>
            {metaStatusPcare(order?.pcare_status).label}
          </StatusBadge>
          {order?.pcare_no_kunjungan ? (
            <span className="tnum text-[11px] text-muted-foreground">
              No. kunjungan {order.pcare_no_kunjungan}
            </span>
          ) : null}
        </div>

        <ul className="space-y-1">
          <Baris label="Pendaftaran" isi={progres.pendaftaran} />
          <Baris label="Kunjungan" isi={progres.kunjungan} />
          <Baris label="MCU" isi={progres.mcu} />
          <Baris label="Tandai manual" isi={progres.manual} />
          {Object.entries(items).map(([id, isi]) => (
            <Baris key={id} label={isi?.manual ? "Item manual" : "Item tindakan"} isi={isi} />
          ))}
        </ul>

        {order?.pcare_pesan_error ? (
          <div className="rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] text-red-800">
            <p className="font-semibold">Pesan PCare</p>
            <p className="whitespace-pre-wrap break-words">{order.pcare_pesan_error}</p>
          </div>
        ) : null}

        {!progres.pendaftaran && !order?.pcare_pesan_error ? (
          <p className="text-[12px] text-muted-foreground">Belum ada progres pengiriman.</p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}