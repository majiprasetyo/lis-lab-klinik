import { formatTanggal, rupiah } from "@/lib/format";
import { terbilang } from "@/lib/kasir";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";

/** Dokumen cetak A4 rekap klaim BPJS non kapitasi (kop lab dari Pengaturan). */
export function CetakKlaimBpjs({ data, labelPeriode, logoUrl, setting }) {
  const baris = data?.baris || [];
  const rekap = data?.rekap || [];
  const ringkas = data?.ringkasan || {};

  return (
    <div className="mx-auto w-[190mm] bg-white px-[6mm] py-[5mm] text-[9px] leading-snug text-black">
      <div className="flex items-start gap-3 border-b-2 border-black pb-1.5">
        {logoUrl ? <img src={logoUrl} alt="Logo" className="h-12 w-12 object-contain" /> : null}
        <div className="min-w-0 flex-1 text-center">
          <p className="text-[11px] font-bold uppercase leading-tight">
            {setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}
          </p>
          <p className="text-[11px] font-semibold uppercase leading-tight">
            {setting?.kop_2 || "UPTD LABORATORIUM KESEHATAN"}
          </p>
          <p className="leading-tight">{setting?.kop_3 || ""}</p>
          <p className="text-[8px] leading-tight">{setting?.alamat || ""}</p>
          <p className="text-[8px] leading-tight">{setting?.telepon || ""}</p>
        </div>
      </div>

      <div className="mt-2 text-center">
        <p className="text-[11px] font-bold uppercase underline">
          Rekap Klaim BPJS Non Kapitasi
        </p>
        <p>
          Periode pelayanan {labelPeriode} ·{" "}
          {LABEL_LAYANAN_BPJS[data?.jenis_layanan] || "Semua layanan"}
        </p>
        <p className="text-[8px]">Diajukan ke BPJS Kesehatan KC Karawang</p>
      </div>

      <p className="mt-1.5">
        Pasien {ringkas.pasien || 0} · Pemeriksaan {ringkas.pemeriksaan || 0} · Total klaim Rp{" "}
        {rupiah(ringkas.total || 0)}
        {ringkas.dikecualikan
          ? ` · Dikecualikan ${ringkas.dikecualikan} baris (Rp ${rupiah(
              ringkas.nilai_dikecualikan || 0
            )})`
          : ""}
      </p>

      <table className="mt-1.5 w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-0.5 pr-1">No</th>
            <th className="py-0.5 pr-1">Tanggal</th>
            <th className="py-0.5 pr-1">No. lab</th>
            <th className="py-0.5 pr-1">Pasien / NIK</th>
            <th className="py-0.5 pr-1">Kartu BPJS</th>
            <th className="py-0.5 pr-1">Pemeriksaan</th>
            <th className="py-0.5 pr-1 text-right">Tarif</th>
            <th className="py-0.5">Ket.</th>
          </tr>
        </thead>
        <tbody>
          {baris.map((b) => (
            <tr key={`${b.order_id}-${b.test_kode}-${b.no}`} className="border-b border-dotted border-slate-400 align-top">
              <td className="py-0.5 pr-1">{b.no}</td>
              <td className="tnum py-0.5 pr-1">{formatTanggal(b.tanggal)}</td>
              <td className="tnum py-0.5 pr-1">{b.no_lab}</td>
              <td className="py-0.5 pr-1">
                {b.nama_pasien}
                <span className="tnum block text-[7px]">{b.nik || "—"}</span>
              </td>
              <td className="tnum py-0.5 pr-1">{b.no_kartu_bpjs || "—"}</td>
              <td className="py-0.5 pr-1">{b.test_nama}</td>
              <td className="tnum py-0.5 pr-1 text-right">{rupiah(b.tarif)}</td>
              <td className="py-0.5">{b.status_frekuensi === "lebih" ? "Melebihi frekuensi" : "OK"}</td>
            </tr>
          ))}
          {baris.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-2 text-center">
                Tidak ada data.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-0.5 pr-1">Rekap per tes</th>
            <th className="py-0.5 pr-1 text-right">Jumlah</th>
            <th className="py-0.5 pr-1 text-right">Tarif</th>
            <th className="py-0.5 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {rekap.map((r) => (
            <tr key={r.test_kode} className="border-b border-dotted border-slate-400">
              <td className="py-0.5 pr-1">{r.test_nama}</td>
              <td className="tnum py-0.5 pr-1 text-right">{r.jumlah}</td>
              <td className="tnum py-0.5 pr-1 text-right">{rupiah(r.tarif)}</td>
              <td className="tnum py-0.5 text-right">{rupiah(r.subtotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-black font-semibold">
            <td className="py-1">Total klaim</td>
            <td className="tnum py-1 text-right">{ringkas.pemeriksaan || 0}</td>
            <td />
            <td className="tnum py-1 text-right">{rupiah(ringkas.total || 0)}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-1 italic">Terbilang: {terbilang(ringkas.total || 0)}</p>

      <div className="mt-4 flex items-start justify-between gap-6 text-center">
        <div className="w-1/2">
          <p>Mengetahui,</p>
          <p>Kepala UPTD Laboratorium Kesehatan</p>
          <div className="h-12" />
          <p className="border-t border-black pt-0.5">………………………………………</p>
        </div>
        <div className="w-1/2">
          <p>Purwakarta, {formatTanggal(new Date())}</p>
          <p>Petugas Klaim</p>
          <div className="h-12" />
          <p className="border-t border-black pt-0.5">………………………………………</p>
        </div>
      </div>
    </div>
  );
}