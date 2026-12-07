import { formatTanggal, rupiah } from "@/lib/format";
import { terbilang } from "@/lib/kasir";
import { labelBulanPeriode, labelJenisKlaim } from "@/lib/klaim-dokumen";
import { KopSurat } from "./KopSurat";

/** Kuitansi penerimaan pembayaran klaim BPJS — memakai nominal layak hasil verifikasi. */
export function KuitansiKlaim({ klaim, setting, logoUrl }) {
  const nominal = Number(klaim?.nominal_layak) || 0;
  const huruf = terbilang(nominal);
  const rekening = [
    setting?.bank_nama,
    setting?.bank_no_rekening ? `No. ${setting.bank_no_rekening}` : "",
    setting?.bank_atas_nama ? `a.n. ${setting.bank_atas_nama}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto w-[186mm] bg-white px-[2mm] text-[10px] leading-snug text-black">
      <KopSurat setting={setting} logoUrl={logoUrl} />

      <div className="mt-2 text-center">
        <p className="text-[13px] font-bold uppercase underline">Kuitansi</p>
        <p className="mt-1">No: {klaim?.nomor_kuitansi || "—"}</p>
      </div>

      <table className="mt-3 w-full">
        <tbody>
          <tr>
            <td className="w-[38mm] py-1 align-top">Sudah terima dari</td>
            <td className="w-[3mm] py-1 align-top">:</td>
            <td className="py-1 align-top font-semibold">
              BPJS Kesehatan Kantor Cabang Karawang
            </td>
          </tr>
          <tr>
            <td className="py-1 align-top">Uang sejumlah</td>
            <td className="py-1 align-top">:</td>
            <td className="py-1 align-top italic">
              {huruf.charAt(0).toUpperCase() + huruf.slice(1)}
            </td>
          </tr>
          <tr>
            <td className="py-1 align-top">Untuk pembayaran</td>
            <td className="py-1 align-top">:</td>
            <td className="py-1 align-top">
              Tagihan pemeriksaan laboratorium {labelJenisKlaim(klaim?.jenis_layanan)} periode bulan
              pelayanan {labelBulanPeriode(klaim?.periode)}, sesuai Nomor FPK{" "}
              {klaim?.nomor_fpk || "—"}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="tnum mt-3 border-y-2 border-black py-2 text-center text-[16px] font-bold">
        Rp {rupiah(nominal)},-
      </div>

      {rekening ? <p className="mt-1.5">Pembayaran melalui rekening: {rekening}</p> : null}

      <div className="mt-4 flex justify-end">
        <div className="w-[70mm] text-center">
          <p>
            {setting?.kota_ttd || "Purwakarta"},{" "}
            {klaim?.tanggal_surat ? formatTanggal(klaim.tanggal_surat) : "…………"}
          </p>
          <p>Yang menerima,</p>
          <p className="font-semibold">{setting?.nama_laboratorium || ""}</p>
          <div className="my-1 flex h-[16mm] items-center justify-center">
            <div className="flex h-[14mm] w-[24mm] items-center justify-center border border-black text-center text-[7px] leading-tight">
              Meterai
              <br />
              Rp10.000
            </div>
          </div>
          <p className="font-semibold underline">{setting?.nama_pimpinan || "………………………………"}</p>
          <p>{setting?.jabatan_pimpinan || "Pimpinan Laboratorium"}</p>
        </div>
      </div>
    </div>
  );
}