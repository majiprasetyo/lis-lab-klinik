import { rupiah } from "@/lib/format";
import { labelBulanPeriode, labelJenisKlaim } from "@/lib/klaim-dokumen";
import { KopSurat } from "./KopSurat";
import { TandaTangan } from "./TandaTangan";

/** Surat pernyataan kesesuaian dokumen softcopy tagihan klaim dengan aslinya. */
export function SuratPernyataanKlaim({ klaim, setting, logoUrl }) {
  return (
    <div className="mx-auto w-[186mm] bg-white px-[2mm] text-[9.5px] leading-snug text-black">
      <KopSurat setting={setting} logoUrl={logoUrl} />

      <div className="mt-2 text-center">
        <p className="text-[11px] font-bold uppercase leading-tight underline">
          Surat Pernyataan Klaim Tagihan Pelayanan Kesehatan
        </p>
        <p className="mt-1">Nomor: {klaim?.nomor_surat_pernyataan || "—"}</p>
      </div>

      <p className="mt-2">Yang bertanda tangan di bawah ini:</p>
      <table className="mt-0.5 w-full">
        <tbody>
          <Baris label="Nama" nilai={setting?.nama_pimpinan} />
          <Baris label="Jabatan" nilai={setting?.jabatan_pimpinan || "Pimpinan Laboratorium"} />
          <Baris label="Nama Fasilitas Kesehatan" nilai={setting?.nama_laboratorium} />
          <Baris label="Alamat" nilai={setting?.alamat} />
        </tbody>
      </table>

      <p className="mt-2">
        dengan ini menyatakan bahwa dokumen softcopy (PDF) tagihan klaim pelayanan kesehatan dengan
        rincian sebagai berikut:
      </p>

      <table className="mt-1.5 w-full">
        <tbody>
          <Baris label="Jenis klaim" nilai={labelJenisKlaim(klaim?.jenis_layanan)} />
          <Baris label="Bulan pelayanan" nilai={labelBulanPeriode(klaim?.periode)} />
          <Baris label="Nomor FPK" nilai={klaim?.nomor_fpk} />
          <Baris label="Jumlah kasus" nilai={String(klaim?.jumlah_pemeriksaan || 0)} />
          <Baris label="Total tagihan" nilai={`Rp ${rupiah(klaim?.total || 0)}`} />
        </tbody>
      </table>

      <p className="mt-2">
        yang kami ajukan kepada BPJS Kesehatan Kantor Cabang Karawang adalah benar dan sesuai dengan
        dokumen aslinya. Apabila di kemudian hari ditemukan ketidaksesuaian antara dokumen softcopy
        dengan dokumen asli, kami bersedia mengembalikan biaya yang telah dibayarkan oleh BPJS
        Kesehatan sesuai ketentuan yang berlaku.
      </p>
      <p className="mt-1.5">
        Demikian surat pernyataan ini kami buat dengan sebenarnya untuk dipergunakan sebagaimana
        mestinya.
      </p>

      <TandaTangan
        kota={setting?.kota_ttd || "Purwakarta"}
        tanggal={klaim?.tanggal_surat}
        jabatan={setting?.jabatan_pimpinan || "Pimpinan Laboratorium"}
        nama={setting?.nama_pimpinan}
        meterai={false}
      />
    </div>
  );
}

function Baris({ label, nilai }) {
  return (
    <tr>
      <td className="w-[46mm] py-0.5 align-top">{label}</td>
      <td className="w-[3mm] py-0.5 align-top">:</td>
      <td className="py-0.5 align-top">{nilai || "—"}</td>
    </tr>
  );
}