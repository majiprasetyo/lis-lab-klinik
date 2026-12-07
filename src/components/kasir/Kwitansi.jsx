import { formatTanggal, rupiah } from "@/lib/format";
import { labelJenis, labelMetode, terbilang } from "@/lib/kasir";
import { cn } from "@/lib/utils";

/** Kwitansi pembayaran — ukuran A5 atau struk thermal 80mm. */
export function Kwitansi({ setting, payment, logoUrl, ukuran = "a5" }) {
  const a5 = ukuran === "a5";
  const batal = payment.status === "dibatalkan";
  const rincian = Array.isArray(payment.rincian) ? payment.rincian : [];

  return (
    <div
      className={cn(
        "relative mx-auto bg-white text-black",
        a5 ? "w-[148mm] px-[8mm] py-[6mm] text-[11px]" : "w-[72mm] px-[3mm] py-[3mm] text-[10px]"
      )}
    >
      {batal ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rotate-[-18deg] border-4 border-red-600 px-4 py-1 text-3xl font-black tracking-widest text-red-600 opacity-70">
            BATAL
          </span>
        </div>
      ) : null}

      <div className={cn("flex items-start gap-3 border-b border-black pb-2", a5 ? "" : "gap-2")}>
        {logoUrl ? <img src={logoUrl} alt="Logo" className="h-10 w-10 object-contain" /> : null}
        <div className="min-w-0 flex-1 text-center">
          <p className="font-bold uppercase leading-tight">{setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}</p>
          <p className="font-semibold uppercase leading-tight">{setting?.kop_2 || "UPTD LABORATORIUM KESEHATAN"}</p>
          <p className="leading-tight">{setting?.kop_3 || ""}</p>
          <p className="text-[9px] leading-tight">{setting?.alamat || ""}</p>
          <p className="text-[9px] leading-tight">{setting?.telepon || ""}</p>
        </div>
      </div>

      <div className="mt-2 flex items-baseline justify-between">
        <p className={cn("font-bold uppercase tracking-wide", a5 ? "text-[13px]" : "text-[11px]")}>
          Kwitansi Pembayaran
        </p>
        <p className="tnum font-semibold">{payment.no_kwitansi}</p>
      </div>

      <div className="mt-1 space-y-0.5">
        <p>
          Telah terima dari: <span className="font-semibold">{payment.nama_pasien}</span>
        </p>
        <p className="tnum">
          No. lab {payment.no_lab} · Tanggal {formatTanggal(payment.waktu_bayar)}
        </p>
        {payment.instansi_nama ? <p>Penjamin: {payment.instansi_nama}</p> : null}
      </div>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-0.5">Pemeriksaan</th>
            <th className="py-0.5 text-right">Tarif (Rp)</th>
          </tr>
        </thead>
        <tbody>
          {rincian.map((r, i) => (
            <tr key={`${r.kode}-${i}`} className="border-b border-dotted border-slate-400 align-top">
              <td className="py-0.5 pr-1">{r.nama}</td>
              <td className="tnum py-0.5 text-right">{rupiah(r.tarif)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-black font-semibold">
            <td className="py-1">Total</td>
            <td className="tnum py-1 text-right">{rupiah(payment.total)}</td>
          </tr>
          {payment.jenis_bayar === "bayar_langsung" && payment.metode === "tunai" ? (
            <>
              <tr>
                <td className="py-0.5">Diterima</td>
                <td className="tnum py-0.5 text-right">{rupiah(payment.jumlah_diterima)}</td>
              </tr>
              <tr>
                <td className="py-0.5">Kembalian</td>
                <td className="tnum py-0.5 text-right">{rupiah(payment.kembalian)}</td>
              </tr>
            </>
          ) : null}
        </tfoot>
      </table>

      <p className="mt-1 italic">Terbilang: {terbilang(payment.total)}</p>

      <div className="mt-1 space-y-0.5">
        <p>
          Jenis: {labelJenis(payment.jenis_bayar)}
          {payment.metode ? ` · ${labelMetode(payment.metode)}` : ""}
          {payment.no_referensi ? ` · Ref ${payment.no_referensi}` : ""}
        </p>
        {payment.jenis_bayar === "dibebaskan" ? (
          <p>
            Alasan: {payment.alasan_pembebasan_nama || "—"}
            {payment.pemberi_persetujuan ? ` (disetujui ${payment.pemberi_persetujuan})` : ""}
          </p>
        ) : null}
        {payment.jenis_bayar === "tagihan_instansi" ? <p>Ditagihkan ke {payment.instansi_nama}</p> : null}
      </div>

      <div className="mt-3 flex items-end justify-between gap-4">
        <div className="text-[9px] leading-snug">
          <p>Kasir: {payment.kasir_email || "—"}</p>
          {batal ? (
            <p className="text-red-700">
              Dibatalkan: {payment.batal_alasan || "—"}
              {payment.refund ? ` · Refund Rp ${rupiah(payment.refund)}` : ""}
            </p>
          ) : null}
        </div>
        <div className="text-center">
          <p>Purwakarta, {formatTanggal(payment.waktu_bayar)}</p>
          <p>Kasir</p>
          <div className="h-10" />
          <p className="border-t border-black px-2 pt-0.5">{payment.kasir_email || "…"}</p>
        </div>
      </div>
    </div>
  );
}