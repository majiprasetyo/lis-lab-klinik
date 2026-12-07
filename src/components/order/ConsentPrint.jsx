import { formatTanggal, formatTanggalWaktu } from "@/lib/format";

/** Formulir persetujuan tindakan, dicetak A4. */
export function ConsentPrint({ order, consent, ttdUrl }) {
  return (
    <div className="mx-auto w-full max-w-[180mm] bg-white p-6 text-[12px] leading-relaxed text-black">
      <header className="border-b-2 border-black pb-2 text-center">
        <p className="text-[12px] font-semibold uppercase tracking-wide">
          Pemerintah Kabupaten Purwakarta
        </p>
        <p className="text-[15px] font-bold uppercase">UPTD Laboratorium Kesehatan</p>
        <p className="text-[10px] uppercase tracking-wide">
          Laboratorium Kesehatan Daerah · Terakreditasi
        </p>
      </header>

      <h1 className="mt-4 text-center text-[13px] font-bold uppercase underline">
        Formulir Persetujuan Tindakan
      </h1>

      <table className="mt-4 w-full text-[11.5px]">
        <tbody>
          <tr>
            <td className="w-[38mm] py-0.5 align-top">No. laboratorium</td>
            <td className="py-0.5 align-top font-semibold">: {order?.no_lab}</td>
            <td className="w-[32mm] py-0.5 align-top">Tanggal</td>
            <td className="py-0.5 align-top">: {formatTanggalWaktu(consent?.waktu)}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Nama pasien</td>
            <td className="py-0.5 align-top font-semibold">: {order?.nama_pasien}</td>
            <td className="py-0.5 align-top">No. RM</td>
            <td className="py-0.5 align-top">: {order?.no_rm}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Tanggal lahir</td>
            <td className="py-0.5 align-top">
              : {formatTanggal(order?.tgl_lahir)} ({order?.usia_teks || "—"})
            </td>
            <td className="py-0.5 align-top">Jenis kelamin</td>
            <td className="py-0.5 align-top">
              : {order?.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}
            </td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Jenis tindakan</td>
            <td className="py-0.5 align-top font-semibold" colSpan={3}>
              : {consent?.jenis_tindakan}
            </td>
          </tr>
        </tbody>
      </table>

      <p className="mt-4 text-justify">
        Saya yang bertanda tangan di bawah ini menyatakan bahwa saya telah menerima penjelasan
        mengenai tujuan, prosedur, manfaat, dan kemungkinan risiko tindakan tersebut di atas, serta
        telah diberi kesempatan untuk bertanya dan memperoleh jawaban yang memadai. Dengan ini saya
        memberikan <b>persetujuan</b> untuk dilakukan tindakan pengambilan spesimen dan pemeriksaan
        laboratorium sebagaimana dimaksud.
      </p>

      <div className="mt-2 flex items-center gap-2 text-[11.5px]">
        <span>Penjelasan diberikan kepada pasien/keluarga:</span>
        <b>{consent?.penjelasan_diberikan === "ya" ? "Ya" : "Belum"}</b>
      </div>

      <div className="mt-6 flex justify-between gap-8">
        <div className="w-[70mm] text-center">
          <p className="text-[11.5px]">Yang memberi persetujuan</p>
          <div className="mt-1 flex h-[24mm] items-center justify-center border border-dashed border-black">
            {ttdUrl ? (
              <img src={ttdUrl} alt="Tanda tangan" className="max-h-[22mm] max-w-full object-contain" />
            ) : null}
          </div>
          <p className="mt-1 font-semibold underline">{consent?.nama_penandatangan}</p>
          <p className="text-[11px]">{consent?.hubungan_dengan_pasien}</p>
        </div>

        <div className="w-[70mm] text-center">
          <p className="text-[11.5px]">Saksi</p>
          <div className="mt-1 h-[24mm] border border-dashed border-black" />
          <p className="mt-1 font-semibold underline">{consent?.saksi || "—"}</p>
        </div>
      </div>

      <p className="mt-6 text-[9.5px] text-neutral-600">
        Dokumen ini dihasilkan oleh LIS UPTD Laboratorium Kesehatan Kabupaten Purwakarta dan
        merupakan bagian dari rekam medis pasien.
      </p>
    </div>
  );
}