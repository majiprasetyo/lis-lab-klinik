import { KopSurat } from "@/components/kasir/dokumen/KopSurat";
import { alamatTinggal } from "@/lib/domisili";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { samarkanNomor } from "@/lib/nik-samar";
import { labelJk, namaBersapaan } from "@/lib/pasien";
import { perKelompok } from "@/lib/rekam-medis";
import { usiaTeks } from "@/lib/waktu";

/** Ringkasan rekam medis laboratorium, dicetak A4 (atau disimpan sebagai PDF dari dialog cetak). */
export function RekamMedisCetak({ data }) {
  if (!data) return null;
  const { pasien, kunjungan, periode, setting, logoUrl, oleh, waktu } = data;
  const identitas = [
    ["Nama pasien", namaBersapaan(pasien)],
    ["No. rekam medis", pasien.no_rm],
    ["NIK", samarkanNomor(pasien.nik)],
    ["Tanggal lahir", `${formatTanggal(pasien.tgl_lahir)} (${usiaTeks(pasien.tgl_lahir)})`],
    ["Jenis kelamin", labelJk(pasien.jenis_kelamin)],
    ["Alamat", alamatTinggal(pasien)],
  ];
  return (
    <div className="mx-auto w-full bg-white text-[11px] leading-snug text-black">
      <KopSurat setting={setting} logoUrl={logoUrl} />
      <h1 className="mt-3 text-center text-[14px] font-bold uppercase underline">
        Ringkasan Rekam Medis Laboratorium
      </h1>
      <p className="text-center">
        Periode: {periode} · {kunjungan.length} kunjungan
      </p>
      <table className="mt-3">
        <tbody>
          {identitas.map(([l, v]) => (
            <tr key={l} className="align-top">
              <td className="w-[32mm]">{l}</td>
              <td className="w-[4mm]">:</td>
              <td className="font-semibold">{v || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {kunjungan.map((k) => (
        <section key={k.id} className="mt-3">
          <h2 className="break-after-avoid border-b border-black font-bold">
            {formatTanggalWaktu(k.waktu)} · {k.sumber}
            {k.no_lab ? ` · ${k.no_lab}` : ""}
          </h2>
          {k.anamnesis ? <p>Anamnesis: {k.anamnesis}</p> : null}
          {k.diagnosis || k.icd10 ? (
            <p>Diagnosis: {[k.diagnosis, k.icd10].filter(Boolean).join(" — ")}</p>
          ) : null}
          {k.obat ? <p>Obat: {k.obat}</p> : null}
          {perKelompok(k.hasil).map((g, i) => (
            <div key={i} className="mt-1">
              <p className="break-after-avoid font-semibold">{g.judul}</p>
              <table className="w-full table-fixed">
                <tbody>
                  {g.isi.map((h, j) => (
                    <tr key={j} className="break-inside-avoid border-b border-gray-300 align-top">
                      <td className="w-[40%] pr-2">{h.nama}</td>
                      <td className={`break-words pr-2 ${h.abnormal ? "font-bold" : ""}`}>
                        {[h.nilai, h.satuan].filter(Boolean).join(" ")}
                        {h.abnormal && !h.nilai.includes("*") ? " *" : ""}
                        {h.catatan ? ` (${h.catatan})` : ""}
                      </td>
                      <td className="w-[28%]">{h.rujukan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {k.belum.length ? (
            <p className="mt-0.5 italic">
              {k.sumber === "LIS" ? "Belum ada hasil tervalidasi" : "Hasil tidak tercatat"}:{" "}
              {k.belum.join(", ")}
            </p>
          ) : null}
        </section>
      ))}

      <p className="mt-4 border-t border-black pt-1 text-[9px]">
        * = di luar rujukan atau ditandai di aplikasi asal. Hasil e-Labkesda disalin apa adanya, tanpa
        satuan & nilai rujukan. Rahasia medis: hanya untuk pasien dan tenaga kesehatan yang berwenang.
        Dicetak {formatTanggalWaktu(waktu)} oleh {oleh}.
      </p>
    </div>
  );
}
