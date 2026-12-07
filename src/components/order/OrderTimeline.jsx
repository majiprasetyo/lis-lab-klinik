import { useMemo } from "react";
import { Panel } from "@/components/common/Panel";
import { formatTanggalWaktu } from "@/lib/format";
import { labelHubungan, labelMediaSerah } from "@/lib/serah";
import { cn } from "@/lib/utils";

const DOT = {
  blue: "bg-sky-500",
  teal: "bg-teal-500",
  green: "bg-emerald-500",
  purple: "bg-violet-500",
  red: "bg-red-500",
  gray: "bg-slate-400",
};

/** Linimasa order: dibuat, sampling, diterima, dicetak, diserahkan. */
export function OrderTimeline({ order, specimens = [], printLogs = [], handovers = [] }) {
  const events = useMemo(() => {
    const list = [];
    if (order?.tgl_permintaan) {
      list.push({
        waktu: order.tgl_permintaan,
        tone: "blue",
        judul: "Order dibuat",
        detail: `No. lab ${order.no_lab}${order.pengirim_nama ? ` · ${order.pengirim_nama}` : ""}`,
      });
    }
    specimens.forEach((s) => {
      if (s.waktu_ambil) {
        list.push({
          waktu: s.waktu_ambil,
          tone: "teal",
          judul: `Sampling ${s.jenis_spesimen}`,
          detail: `oleh ${s.pengambil_email || "—"}${s.lokasi_ambil ? ` · ${s.lokasi_ambil}` : ""}`,
        });
      }
      if (s.waktu_terima) {
        list.push({
          waktu: s.waktu_terima,
          tone: "green",
          judul: `Diterima ${s.jenis_spesimen}`,
          detail: `oleh ${s.penerima_email || "—"} · kondisi ${
            s.kondisi === "tidak_baik" ? "tidak baik" : "baik"
          }`,
        });
      }
      if (s.waktu_tolak) {
        list.push({
          waktu: s.waktu_tolak,
          tone: "red",
          judul: `Ditolak ${s.jenis_spesimen}`,
          detail: `${s.alasan_tolak || "—"}${s.catatan_tolak ? ` · ${s.catatan_tolak}` : ""}`,
        });
      }
      if (s.waktu_buang) {
        list.push({
          waktu: s.waktu_buang,
          tone: "gray",
          judul: `Dibuang ${s.jenis_spesimen}`,
          detail: `oleh ${s.pembuang_email || "—"}`,
        });
      }
    });
    printLogs.forEach((p) => {
      if (!p.waktu_cetak) return;
      list.push({
        waktu: p.waktu_cetak,
        tone: "purple",
        judul: `Hasil dicetak${p.versi_cetak ? ` (ke-${p.versi_cetak})` : ""}`,
        detail: `oleh ${p.dicetak_oleh_email || "—"}`,
      });
    });
    handovers.forEach((h) => {
      if (!h.waktu_serah) return;
      list.push({
        waktu: h.waktu_serah,
        tone: "green",
        judul: "Hasil diserahkan",
        detail: `kepada ${h.diserahkan_ke || "—"} · ${labelHubungan(h.hubungan)} · ${labelMediaSerah(
          h.media
        )}${h.catatan ? ` · ${h.catatan}` : ""}`,
      });
    });
    return list.sort((a, b) => String(a.waktu).localeCompare(String(b.waktu)));
  }, [order, specimens, printLogs, handovers]);

  return (
    <Panel title="Linimasa" description="Jejak waktu order, spesimen, cetak, dan serah hasil">
      {!events.length ? (
        <p className="text-[12px] text-muted-foreground">Belum ada kejadian tercatat.</p>
      ) : (
        <ol className="relative space-y-2 border-l border-border pl-4">
          {events.map((e, i) => (
            <li key={`${e.waktu}-${i}`} className="relative">
              <span
                className={cn(
                  "absolute -left-[21px] top-1 h-2 w-2 rounded-full ring-2 ring-card",
                  DOT[e.tone] || DOT.gray
                )}
              />
              <p className="text-[12px] font-semibold text-foreground">{e.judul}</p>
              <p className="tnum text-[11px] text-muted-foreground">
                {formatTanggalWaktu(e.waktu)} · {e.detail}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}