import { formatTanggal, rupiah } from "@/lib/format";
import { terbilang } from "@/lib/kasir";

/** Dokumen tagihan instansi (cetak/PDF). */
export function DokumenTagihan({ setting, tagihan, logoUrl }) {
  const daftar = Array.isArray(tagihan.daftar) ? tagihan.daftar : [];
  return (
    <div className="mx-auto w-[190mm] bg-white p-[10mm] text-[11px] text-black">
      <div className="flex items-start gap-3 border-b border-black pb-2">
        {logoUrl ? <img src={logoUrl} alt="Logo" className="h-12 w-12 object-contain" /> : null}
        <div className="min-w-0 flex-1 text-center">
          <p className="font-bold uppercase leading-tight">{setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}</p>
          <p className="font-semibold uppercase leading-tight">{setting?.kop_2 || "UPTD LABORATORIUM KESEHATAN"}</p>
          <p className="leading-tight">{setting?.kop_3 || ""}</p>
          <p className="text-[9px] leading-tight">{setting?.alamat || ""}</p>
          <p className="text-[9px] leading-tight">{setting?.telepon || ""}</p>
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between">
        <div>
          <p className="font-bold uppercase">Tagihan Pemeriksaan Laboratorium</p>
          <p className="tnum">Nomor: {tagihan.nomor}</p>
          <p>Periode: {tagihan.periode}</p>
        </div>
        <div className="text-right">
          <p>Tanggal: {formatTanggal(tagihan.tanggal)}</p>
          <p>Status: {tagihan.status}</p>
        </div>
      </div>

      <div className="mt-2">
        <p>Kepada:</p>
        <p className="font-semibold">{tagihan.instansi_nama}</p>
      </div>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-1">No</th>
            <th className="py-1">No. lab</th>
            <th className="py-1">Nama pasien</th>
            <th className="py-1">Kwitansi</th>
            <th className="py-1 text-right">Jumlah (Rp)</th>
          </tr>
        </thead>
        <tbody>
          {daftar.map((d, i) => (
            <tr key={`${d.order_id}-${i}`} className="border-b border-slate-300">
              <td className="py-0.5">{i + 1}</td>
              <td className="tnum py-0.5">{d.no_lab}</td>
              <td className="py-0.5">{d.nama_pasien}</td>
              <td className="tnum py-0.5">{d.no_kwitansi}</td>
              <td className="tnum py-0.5 text-right">{rupiah(d.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-black font-semibold">
            <td colSpan={4} className="py-1">
              Total tagihan
            </td>
            <td className="tnum py-1 text-right">{rupiah(tagihan.total)}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-1 italic">Terbilang: {terbilang(tagihan.total)}</p>

      <div className="mt-8 flex justify-between">
        <div className="text-center">
          <p>Mengetahui,</p>
          <p>Kepala UPTD</p>
          <div className="h-14" />
          <p className="border-t border-black px-4 pt-0.5">………………………………</p>
        </div>
        <div className="text-center">
          <p>Purwakarta, {formatTanggal(tagihan.tanggal)}</p>
          <p>Kasir</p>
          <div className="h-14" />
          <p className="border-t border-black px-4 pt-0.5">………………………………</p>
        </div>
      </div>
    </div>
  );
}