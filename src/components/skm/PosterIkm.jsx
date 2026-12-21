import { formatTanggal } from "@/lib/format";
import { PENDIDIKAN_SKM } from "@/lib/skm";

/**
 * Format Publikasi IKM di Ruang Pelayanan sesuai Lampiran IV Permenpan RB No. 14 Tahun 2017.
 * Dirancang siap cetak A4 di dalam PrintArea maupun pratinjau layar.
 */
export function PosterIkm({ setting, hasil, from, to }) {
  const unit =
    String(setting?.kop_3 || setting?.nama_laboratorium || "").trim() ||
    "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA";
  const pemda = [setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA", setting?.kop_2 || "DINAS KESEHATAN"]
    .filter(Boolean)
    .join(" · ");
  const ikmBulat = hasil.jumlah ? hasil.nilaiIkm.toFixed(2).replace(".", ",") : "—";
  const { kelamin, pendidikan } = hasil.profil;

  return (
    <div className="mx-auto w-[186mm] border-2 border-black bg-white p-7 text-black">
      <div className="border-b-2 border-black pb-4 text-center">
        <p className="text-[18px] font-extrabold uppercase tracking-wide">
          Indeks Kepuasan Masyarakat (IKM)
        </p>
        <p className="mt-1 text-[16px] font-bold uppercase">{unit}</p>
        <p className="mt-0.5 text-[13px] font-semibold uppercase text-slate-700">{pemda}</p>
        <p className="mt-1.5 text-[13px] font-semibold">
          Periode: {formatTanggal(from)} s/d {formatTanggal(to)}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-[1fr_1.15fr] gap-4">
        <div className="flex flex-col border-2 border-black">
          <div className="border-b-2 border-black bg-slate-100 py-2 text-center text-[15px] font-extrabold uppercase tracking-wider">
            Nilai IKM
          </div>
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
            <p className="tnum text-[76px] font-black leading-none tracking-tight">{ikmBulat}</p>
            {hasil.jumlah ? (
              <div className="mt-4 rounded border-2 border-black px-4 py-1.5">
                <p className="text-[16px] font-extrabold uppercase">
                  Mutu {hasil.mutu.mutu} · {hasil.mutu.kinerja}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col border-2 border-black">
          <div className="border-b-2 border-black bg-slate-100 px-3 py-2 text-[12.5px] font-bold uppercase">
            Nama Layanan: Pelayanan Laboratorium Kesehatan
          </div>
          <div className="flex-1 p-4 text-[13px]">
            <p className="mb-2 text-center text-[14px] font-extrabold uppercase underline">
              Responden
            </p>
            <table className="w-full">
              <tbody>
                <tr>
                  <td className="w-[125px] py-1 font-semibold">JUMLAH</td>
                  <td className="w-4 py-1">:</td>
                  <td className="tnum py-1 font-bold">{hasil.jumlah} orang</td>
                </tr>
                <tr>
                  <td className="py-1 font-semibold">JENIS KELAMIN</td>
                  <td className="py-1">:</td>
                  <td className="tnum py-1">
                    L = <b>{kelamin.L}</b> orang / P = <b>{kelamin.P}</b> orang
                  </td>
                </tr>
                {PENDIDIKAN_SKM.map((p, idx) => (
                  <tr key={p}>
                    <td className="py-0.5 font-semibold">{idx === 0 ? "PENDIDIKAN" : ""}</td>
                    <td className="py-0.5">{idx === 0 ? ":" : ""}</td>
                    <td className="tnum py-0.5">
                      <span className="inline-block w-12 font-semibold">{p}</span> ={" "}
                      <b>{pendidikan[p] || 0}</b> orang
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 border-t border-slate-300 pt-2 text-[12px]">
              <b>Periode Survei:</b> {formatTanggal(from)} s/d {formatTanggal(to)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-black pt-4 text-center text-[12px] font-semibold uppercase leading-relaxed">
        <p>Terima kasih atas penilaian yang telah Anda berikan</p>
        <p>
          Masukan Anda sangat bermanfaat untuk kemajuan unit kami agar terus memperbaiki dan
          meningkatkan kualitas pelayanan bagi masyarakat
        </p>
      </div>
    </div>
  );
}
