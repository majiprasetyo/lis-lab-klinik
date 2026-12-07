import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Send } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { WARNA_STATUS_KIRIM } from "@/lib/satusehat";

function Kartu({ label, nilai, ikon: Ikon, tone }) {
  const warna = {
    blue: "border-sky-200 bg-sky-50 text-sky-700",
    green: "border-emerald-200 bg-emerald-50 text-emerald-700",
    red: "border-red-200 bg-red-50 text-red-700",
    yellow: "border-yellow-300 bg-yellow-50 text-yellow-800",
  }[tone];
  return (
    <div className={`flex items-center gap-2 rounded border px-2.5 py-2 ${warna}`}>
      <Ikon className="h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="tnum text-[18px] font-bold leading-none">{nilai ?? 0}</p>
        <p className="mt-0.5 text-[11px] leading-tight">{label}</p>
      </div>
    </div>
  );
}

/** Ringkasan status pengiriman + daftar order siap kirim (tanpa kirim massal). */
export function RingkasanPengiriman({ ringkasan }) {
  const h = ringkasan?.hitung || {};
  const daftar = ringkasan?.daftar || [];
  const terakhir = ringkasan?.terakhir || [];

  return (
    <Panel
      title="Status pengiriman"
      description="Semua pengiriman manual per order — tidak ada pengiriman otomatis atau massal."
    >
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Kartu label="Siap kirim" nilai={h.siap} ikon={Send} tone="blue" />
        <Kartu label="Terkirim" nilai={h.terkirim} ikon={CheckCircle2} tone="green" />
        <Kartu label="Gagal / sebagian" nilai={h.gagal} ikon={AlertTriangle} tone="red" />
        <Kartu label="Perlu koreksi" nilai={h.perlu_koreksi} ikon={RefreshCw} tone="yellow" />
      </div>

      <div className="mt-3">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Order siap kirim ({daftar.length})
        </p>
        {daftar.length ? (
          <div className="overflow-hidden rounded border border-border">
            <table className="w-full text-[12px]">
              <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-1.5">No. Lab</th>
                  <th className="px-2 py-1.5">Pasien</th>
                  <th className="px-2 py-1.5">Tanggal</th>
                  <th className="px-2 py-1.5">Tes</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {daftar.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="tnum px-2 py-1.5 font-semibold">{o.no_lab}</td>
                    <td className="px-2 py-1.5">{o.nama_pasien}</td>
                    <td className="tnum px-2 py-1.5">{formatTanggal(o.tgl_permintaan)}</td>
                    <td className="tnum px-2 py-1.5">{o.jumlah_tes}</td>
                    <td className="px-2 py-1.5 text-right">
                      <Link
                        to="/order/$orderId"
                        params={{ orderId: o.id }}
                        className="font-semibold text-primary hover:underline"
                      >
                        Buka
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded border border-dashed border-border px-2.5 py-3 text-center text-[12px] text-muted-foreground">
            Tidak ada order yang memenuhi syarat pengiriman saat ini.
          </p>
        )}
      </div>

      {terakhir.length ? (
        <div className="mt-3">
          <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Clock className="h-3 w-3" />
            Pengiriman terakhir
          </p>
          <ul className="space-y-1">
            {terakhir.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-1 text-[12px] last:border-0"
              >
                <div className="flex items-center gap-1.5">
                  <Link
                    to="/order/$orderId"
                    params={{ orderId: s.order_id }}
                    className="tnum font-semibold text-foreground hover:underline"
                  >
                    {s.no_lab}
                  </Link>
                  <StatusBadge tone={WARNA_STATUS_KIRIM[s.status] || "gray"}>
                    {s.status_label}
                  </StatusBadge>
                </div>
                <span className="tnum text-[11px] text-muted-foreground">
                  {formatTanggalWaktu(s.waktu)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}