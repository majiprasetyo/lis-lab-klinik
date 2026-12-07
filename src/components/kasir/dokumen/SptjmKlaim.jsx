import { rupiah } from "@/lib/format";
import { labelBulanPeriode, labelJenisKlaim } from "@/lib/klaim-dokumen";
import { KopSurat } from "./KopSurat";
import { TandaTangan } from "./TandaTangan";

/** SPTJM — surat pernyataan tanggung jawab mutlak pengajuan klaim. */
export function SptjmKlaim({ klaim, setting, logoUrl }) {
  return (
    <div className="mx-auto w-[186mm] bg-white px-[2mm] text-[9.5px] leading-snug text-black">
      <KopSurat setting={setting} logoUrl={logoUrl} />

      <div className="mt-2 text-center">
        <p className="text-[11px] font-bold uppercase leading-tight underline">
          Surat Pernyataan Tanggung Jawab Mutlak
        </p>
        <p className="text-[11px] font-bold uppercase leading-tight underline">
          Pengajuan Klaim Biaya Pelayanan Kesehatan
        </p>
        <p className="mt-1">Nomor: {klaim?.nomor_fpk || "—"}</p>
      </div>

      <p className="mt-2">Yang bertanda tangan di bawah ini:</p>
      <table className="mt-0.5 w-full">
        <tbody>
          <Baris label="Nama" nilai={setting?.nama_pimpinan} />
          <Baris label="Jabatan" nilai={setting?.jabatan_pimpinan || "Pimpinan Laboratorium"} />
          <Baris label="Nama Fasilitas Kesehatan" nilai={setting?.nama_laboratorium} />
          <Baris label="Kode Faskes" nilai={setting?.kode_faskes_bpjs} />
          <Baris label="Alamat" nilai={setting?.alamat} />
        </tbody>
      </table>

      <p className="mt-2">dengan ini menyatakan bahwa:</p>
      <ol className="mt-1 list-decimal space-y-1 pl-4">
        <li>
          Bertanggung jawab penuh atas kebenaran dan kelengkapan seluruh dokumen pengajuan klaim
          biaya pelayanan kesehatan yang kami ajukan kepada BPJS Kesehatan Kantor Cabang Karawang,
          dan dokumen tersebut siap untuk diaudit sewaktu-waktu oleh pihak yang berwenang.
        </li>
        <li>
          Apabila di kemudian hari terbukti bahwa data atau dokumen yang kami ajukan tidak benar dan
          menimbulkan kerugian negara, kami bersedia mengembalikan kerugian tersebut sesuai ketentuan
          peraturan perundang-undangan yang berlaku.
        </li>
      </ol>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="bg-slate-100 text-left">
            <th className="w-[10mm] border border-black px-1 py-0.5 text-center">No</th>
            <th className="border border-black px-1 py-0.5">Jenis Klaim</th>
            <th className="border border-black px-1 py-0.5">Bulan Layanan</th>
            <th className="border border-black px-1 py-0.5 text-right">Jumlah Kasus</th>
            <th className="border border-black px-1 py-0.5 text-right">Biaya (Rp)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-1 py-0.5 text-center">1</td>
            <td className="border border-black px-1 py-0.5">
              {labelJenisKlaim(klaim?.jenis_layanan)}
            </td>
            <td className="border border-black px-1 py-0.5">
              {labelBulanPeriode(klaim?.periode)}
            </td>
            <td className="tnum border border-black px-1 py-0.5 text-right">
              {klaim?.jumlah_pemeriksaan || 0}
            </td>
            <td className="tnum border border-black px-1 py-0.5 text-right">
              {rupiah(klaim?.total || 0)}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <td colSpan={3} className="border border-black px-1 py-0.5 text-center">
              TOTAL
            </td>
            <td className="tnum border border-black px-1 py-0.5 text-right">
              {klaim?.jumlah_pemeriksaan || 0}
            </td>
            <td className="tnum border border-black px-1 py-0.5 text-right">
              {rupiah(klaim?.total || 0)}
            </td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-2">
        Demikian surat pernyataan ini kami buat dengan sebenar-benarnya dan penuh tanggung jawab.
      </p>

      <TandaTangan
        kota={setting?.kota_ttd || "Purwakarta"}
        tanggal={klaim?.tanggal_surat}
        jabatan={setting?.jabatan_pimpinan || "Pimpinan Laboratorium"}
        nama={setting?.nama_pimpinan}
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