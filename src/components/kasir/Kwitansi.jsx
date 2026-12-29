import { formatTanggal, formatTanggalWaktu, rupiah } from "@/lib/format";
import { labelJenis, labelMetode, labelSalinan, namaKasirCetak, terbilangKapital } from "@/lib/kasir";
import { LABEL_PENJAMIN } from "@/lib/fktp-mitra";
import { QrVerifikasi } from "@/components/common/QrVerifikasi";
import { cn } from "@/lib/utils";

const CAP_STATUS = {
  lunas: "LUNAS",
  dibebaskan: "DIBEBASKAN",
  ditagihkan: "DITAGIHKAN KE INSTANSI",
};

function urlVerifikasi(token) {
  if (!token || typeof window === "undefined") return "";
  return `${window.location.origin}/verifikasi/${token}`;
}

/**
 * Kwitansi pembayaran — ukuran A5, continuous form 9,5"×11", atau struk thermal 80mm.
 * `salinanKe`: nomor cetakan (1 = asli, ≥2 diberi cap SALINAN ke-n).
 * `token`: token verifikasi publik untuk QR (bila belum ada, QR belum ditampilkan).
 */
export function Kwitansi({ setting, payment, order, logoUrl, ukuran = "a5", salinanKe, token }) {
  const lebar = ukuran !== "thermal";
  const a5 = lebar;
  const cf = ukuran === "cf_95x11";
  const batal = payment.status === "dibatalkan";
  const rincian = Array.isArray(payment.rincian) ? payment.rincian : [];
  const tunai = payment.jenis_bayar === "bayar_langsung" && payment.metode === "tunai";
  const nonTunai =
    payment.jenis_bayar === "bayar_langsung" && ["qris", "transfer"].includes(payment.metode);
  const salinan = labelSalinan(salinanKe);
  const kasir = namaKasirCetak(payment);
  const nip = String(payment.kasir_nip || "").trim();
  const noRm = String(order?.no_rm || "").trim();
  const penjamin =
    payment.instansi_nama || (order?.penjamin ? LABEL_PENJAMIN[order.penjamin] : "") || "Umum";
  const kota = String(setting?.kota_ttd || "").trim() || "Purwakarta";
  const qr = urlVerifikasi(token || payment.token_verifikasi);
  const cap = batal ? "BATAL" : CAP_STATUS[payment.status] || "";

  const blokQr = qr ? (
    <div className={cn("flex items-center gap-2", a5 ? "" : "flex-col text-center")}>
      <QrVerifikasi teks={qr} className={a5 ? "h-[22mm] w-[22mm]" : "h-[26mm] w-[26mm]"} />
      <p className={cn("leading-snug", a5 ? "max-w-[46mm] text-[8.5px]" : "text-[8.5px]")}>
        Pindai untuk cek keaslian kuitansi (nomor, total, status).
      </p>
    </div>
  ) : (
    <p className="text-[8.5px] italic text-slate-500">QR verifikasi terbit saat dicetak.</p>
  );

  return (
    <div
      className={cn(
        "relative mx-auto bg-white text-black",
        cf
          ? "w-[200mm] px-[10mm] py-[8mm] text-[12px]"
          : a5
            ? "w-[148mm] px-[8mm] py-[6mm] text-[11px]"
            : "w-[72mm] px-[3mm] py-[3mm] text-[10px]"
      )}
    >
      {batal ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rotate-[-18deg] border-4 border-red-600 px-4 py-1 text-3xl font-black tracking-widest text-red-600 opacity-70">
            BATAL
          </span>
        </div>
      ) : null}

      {salinan && !a5 ? (
        <p className="mb-1 border-2 border-black py-0.5 text-center text-[11px] font-black tracking-widest">
          {salinan}
        </p>
      ) : null}

      <div
        className={cn(
          "flex items-start border-b border-black pb-2",
          a5 ? "gap-3" : "flex-col items-center gap-1"
        )}
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Logo"
            className={cn("object-contain", a5 ? "h-14 w-14" : "h-10 w-10")}
          />
        ) : null}
        <div className="min-w-0 flex-1 text-center">
          <p className="font-bold uppercase leading-tight">
            {setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}
          </p>
          {setting?.kop_2 ? (
            <p className="font-semibold uppercase leading-tight">{setting.kop_2}</p>
          ) : null}
          <p className="font-bold uppercase leading-tight">
            {setting?.kop_3 || "UPTD LABORATORIUM KESEHATAN"}
          </p>
          {setting?.alamat ? <p className="text-[9px] leading-tight">{setting.alamat}</p> : null}
          {setting?.telepon ? <p className="text-[9px] leading-tight">{setting.telepon}</p> : null}
        </div>
        {a5 && logoUrl ? <div className="h-14 w-14" aria-hidden /> : null}
      </div>

      <div className={cn("mt-2", a5 ? "flex items-baseline justify-between" : "text-center")}>
        <p className={cn("font-bold uppercase tracking-wide", a5 ? "text-[13px]" : "text-[11px]")}>
          Kuitansi Pembayaran
        </p>
        <p className="tnum font-semibold">
          {salinan && a5 ? (
            <span className="mr-2 border-2 border-black px-1.5 py-0.5 text-[10px] font-black tracking-widest">
              {salinan}
            </span>
          ) : null}
          {payment.no_kwitansi}
        </p>
      </div>

      <table className="mt-1 w-full">
        <tbody className="align-top">
          <tr>
            <td className="w-[34%] pr-1 text-slate-700">Telah terima dari</td>
            <td className="font-semibold">{payment.nama_pasien}</td>
          </tr>
          {noRm ? (
            <tr>
              <td className="pr-1 text-slate-700">No. RM</td>
              <td className="tnum">{noRm}</td>
            </tr>
          ) : null}
          <tr>
            <td className="pr-1 text-slate-700">No. lab</td>
            <td className="tnum">{payment.no_lab}</td>
          </tr>
          <tr>
            <td className="pr-1 text-slate-700">Tanggal</td>
            <td className="tnum">{formatTanggalWaktu(payment.waktu_bayar)}</td>
          </tr>
          <tr>
            <td className="pr-1 text-slate-700">Penjamin</td>
            <td>{penjamin}</td>
          </tr>
        </tbody>
      </table>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-0.5">Pemeriksaan</th>
            <th className="py-0.5 text-right">Tarif (Rp)</th>
          </tr>
        </thead>
        <tbody>
          {rincian.map((r, i) => (
            <tr
              key={`${r.kode}-${i}`}
              className="border-b border-dotted border-slate-400 align-top"
            >
              <td className="py-0.5 pr-1">{r.nama}</td>
              <td className="tnum py-0.5 text-right">{rupiah(r.tarif)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-black font-bold">
            <td className="py-1">Total</td>
            <td className="tnum py-1 text-right">{rupiah(payment.total)}</td>
          </tr>
          {tunai ? (
            <>
              <tr>
                <td className="py-0.5">Diterima (tunai)</td>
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

      <p className="mt-1 italic">Terbilang: {terbilangKapital(payment.total)}</p>

      {/* Kuitansi batal sudah memakai cap BATAL melintang. */}
      {a5 && cap && !batal ? (
        <p className="float-right ml-3 mt-1 border-2 border-black px-3 py-0.5 text-[14px] font-black tracking-[0.2em]">
          {cap}
        </p>
      ) : null}

      <div className="mt-1 space-y-0.5">
        <p>
          Pembayaran: {labelJenis(payment.jenis_bayar)}
          {payment.metode ? ` · ${labelMetode(payment.metode)}` : ""}
        </p>
        {nonTunai ? (
          <p className="tnum">
            {payment.metode === "qris" ? "No. referensi (RRN)" : "No. referensi transfer"}:{" "}
            {payment.no_referensi ? (
              <span className="font-semibold">{payment.no_referensi}</span>
            ) : (
              <span className="italic">belum dicatat</span>
            )}
          </p>
        ) : null}
        {payment.jenis_bayar === "dibebaskan" ? (
          <p>
            Alasan: {payment.alasan_pembebasan_nama || "—"}
            {payment.keterangan_bebas ? ` · ${payment.keterangan_bebas}` : ""}
            {payment.pemberi_persetujuan ? ` (disetujui ${payment.pemberi_persetujuan})` : ""}
          </p>
        ) : null}
        {payment.jenis_bayar === "tagihan_instansi" ? (
          <p>
            Ditagihkan ke {payment.instansi_nama}
            {payment.instansi_no_pks ? ` · PKS ${payment.instansi_no_pks}` : ""}
          </p>
        ) : null}
        {setting?.dasar_tarif ? (
          <p className="text-[9px] leading-snug">{setting.dasar_tarif}</p>
        ) : null}
        {batal ? (
          <p className="text-red-700">
            Dibatalkan: {payment.batal_alasan || "—"}
            {payment.refund ? ` · Refund Rp ${rupiah(payment.refund)}` : ""}
          </p>
        ) : null}
      </div>

      {a5 ? (
        <div className="clear-both flex items-end justify-between gap-4 pt-3">
          {blokQr}
          <div className="min-w-[48mm] text-center">
            <p>
              {kota}, {formatTanggal(payment.waktu_bayar)}
            </p>
            <p>Kasir</p>
            {/* Ruang tanda tangan & stempel */}
            <div className="h-16" />
            <p className="border-t border-black px-2 pt-0.5 font-semibold">
              {kasir || "(.................................)"}
            </p>
            {nip ? <p className="tnum text-[10px]">NIP {nip}</p> : null}
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-col items-center gap-1.5 border-t border-dashed border-black pt-2 text-center">
          {cap ? (
            <p className="border-2 border-black px-3 py-0.5 text-[14px] font-black tracking-[0.2em]">
              {cap}
            </p>
          ) : null}
          <p className="text-[9px] leading-snug">
            Kasir: {kasir || "—"}
            {nip ? ` · NIP ${nip}` : ""}
          </p>
          {blokQr}
          <p className="text-[8.5px]">Simpan struk ini sebagai bukti pembayaran.</p>
        </div>
      )}
    </div>
  );
}
