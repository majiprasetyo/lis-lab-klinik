import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggalWaktu } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import { perKelompok } from "@/lib/rekam-medis";

function Klinis({ label, children }) {
  if (!children) return null;
  return (
    <p className="text-[12px]">
      <span className="text-muted-foreground">{label}: </span>
      <span className="whitespace-pre-line font-medium">{children}</span>
    </p>
  );
}

/** Satu kunjungan di rekam medis; hasil langsung terbaca tanpa membuka order. */
export function KunjunganRm({ k, terbuka, bolehBukaOrder }) {
  const lis = k.sumber === "LIS";
  const abnormal = k.hasil.filter((h) => h.abnormal).length;
  const m = lis ? metaOrder(k.status) : null;
  const info = [
    k.umur ? `Usia ${k.umur}` : "",
    k.pengirim ? `Pengirim: ${k.pengirim}` : "",
    k.asal,
    k.pemeriksa ? `Pemeriksa: ${k.pemeriksa}` : "",
    k.penanggung_jawab ? `PJ: ${k.penanggung_jawab}` : "",
  ].filter(Boolean);

  return (
    <details open={terbuka} className="group rounded border border-border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 text-[12px] hover:bg-accent/60 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="tnum font-bold">{formatTanggalWaktu(k.waktu)}</span>
        <StatusBadge tone={lis ? "blue" : "gray"}>{k.sumber}</StatusBadge>
        {k.no_lab ? <span className="tnum text-muted-foreground">{k.no_lab}</span> : null}
        <span className="min-w-[120px] flex-1 truncate text-muted-foreground">
          {k.bagian.join(", ")}
        </span>
        {abnormal ? <StatusBadge tone="red">{abnormal} perlu perhatian</StatusBadge> : null}
        {m && !["selesai", "diserahkan"].includes(k.status) ? (
          <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
        ) : null}
        <span className="tnum text-[11px] text-muted-foreground">{k.hasil.length} hasil</span>
      </summary>

      <div className="space-y-2 border-t border-border px-3 py-2.5">
        <p className="text-[11px] text-muted-foreground">{info.join(" · ")}</p>
        <Klinis label="Anamnesis">{k.anamnesis}</Klinis>
        <Klinis label="Diagnosis">{[k.diagnosis, k.icd10].filter(Boolean).join(" — ")}</Klinis>
        <Klinis label="Obat">{k.obat}</Klinis>

        {perKelompok(k.hasil).map((g, i) => (
          <div key={i}>
            <p className="text-[11px] font-bold text-muted-foreground">{g.judul}</p>
            <table className="w-full max-w-[720px] table-fixed text-[12px]">
              <tbody>
                {g.isi.map((h, j) => (
                  <tr key={j} className="border-b border-border/60 align-top last:border-0">
                    <td className="w-[40%] py-0.5 pr-3">{h.nama}</td>
                    <td
                      className={`tnum break-words py-0.5 pr-3 font-semibold ${
                        h.abnormal ? "text-red-700" : ""
                      }`}
                    >
                      {h.nilai}
                      {h.satuan ? (
                        <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                          {h.satuan}
                        </span>
                      ) : null}
                      {h.kritis ? " (kritis)" : h.abnormal && lis ? " *" : ""}
                      {h.catatan ? (
                        <p className="text-[11px] font-normal text-muted-foreground">{h.catatan}</p>
                      ) : null}
                    </td>
                    <td className="tnum w-[28%] py-0.5 text-[11px] text-muted-foreground">
                      {h.rujukan ? `Rujukan ${h.rujukan}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {k.belum.length ? (
          <p className="text-[11px] text-muted-foreground">
            {lis ? "Belum ada hasil tervalidasi" : "Hasil tidak tercatat di e-Labkesda"}:{" "}
            {k.belum.join(", ")}
          </p>
        ) : null}
        {lis && bolehBukaOrder ? (
          <Link
            to="/order/$orderId"
            params={{ orderId: k.order_id }}
            className="inline-block text-[11px] font-semibold text-primary underline"
          >
            Buka order
          </Link>
        ) : null}
      </div>
    </details>
  );
}
