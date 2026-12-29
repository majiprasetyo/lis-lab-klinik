import { QrVerifikasi } from "@/components/common/QrVerifikasi";
import { KopSurat } from "@/components/kasir/dokumen/KopSurat";
import { alamatTinggal } from "@/lib/domisili";
import { LABEL_PENJAMIN } from "@/lib/fktp-mitra";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { PENGIRIM_APS, labelAsalPerujuk, metaSumber } from "@/lib/konsul";
import { samarkanNomor } from "@/lib/nik-samar";
import { labelPrioritas } from "@/lib/order-meta";
import { formatHp, namaBersapaan } from "@/lib/pasien";
import { pernyataanPemohon } from "@/lib/tujuan-surat";

const gabung = (...bagian) => bagian.filter(Boolean).join(" · ");

function Baris({ label, children }) {
  return (
    <tr>
      <td className="w-[30mm] py-px pr-1 align-top">{label}</td>
      <td className="w-[3mm] py-px align-top">:</td>
      <td className="py-px align-top font-semibold">{children || "—"}</td>
    </tr>
  );
}

function Bagian({ judul, children }) {
  return (
    <section className="mt-3">
      <h2 className="border-b border-black pb-0.5 text-[11px] font-bold uppercase">{judul}</h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

/** Pemeriksaan dikelompokkan per bagian, urutan bagian mengikuti data order. */
function perBagian(items) {
  const map = new Map();
  items.forEach((it) => {
    const b = it.bagian || "Lainnya";
    if (!map.has(b)) map.set(b, []);
    map.get(b).push(it);
  });
  return [...map.entries()];
}

/** Formulir permintaan pemeriksaan laboratorium, dicetak A4. */
export function PermintaanCetak({ data }) {
  if (!data) return null;
  const { order, items, patient, setting, logoUrl, info, tautan } = data;
  const aps = order.sumber_permintaan === "aps";
  const pengantar = order.sumber_permintaan === "pengantar_luar";
  const pernyataan = pernyataanPemohon(order);
  const spesimen = [...new Set(items.map((i) => i.jenis_spesimen).filter(Boolean))];
  const paket = [...new Set(items.map((i) => i.paket_nama).filter(Boolean))];

  return (
    <div className="mx-auto w-full bg-white text-[11.5px] leading-snug text-black">
      <KopSurat setting={setting} logoUrl={logoUrl} />

      <h1 className="mt-3 text-center text-[14px] font-bold uppercase underline">
        Formulir Permintaan Pemeriksaan Laboratorium
      </h1>
      <p className="mt-0.5 text-center text-[12px]">
        No. laboratorium: <b>{order.no_lab}</b>
        {order.prioritas === "cito" ? (
          <b className="ml-2 border-2 border-black px-1.5">CITO</b>
        ) : null}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-x-5">
        <table className="w-full self-start">
          <tbody>
            <Baris label="Nama pasien">{namaBersapaan(order)}</Baris>
            <Baris label="No. rekam medis">{order.no_rm}</Baris>
            <Baris label="NIK">{samarkanNomor(patient?.nik)}</Baris>
            <Baris label="Tanggal lahir">
              {formatTanggal(order.tgl_lahir)}
              {order.usia_teks ? ` (${order.usia_teks})` : ""}
            </Baris>
            <Baris label="Jenis kelamin">
              {{ L: "Laki-laki", P: "Perempuan" }[order.jenis_kelamin]}
            </Baris>
            <Baris label="Alamat">{alamatTinggal(patient)}</Baris>
            <Baris label="No. HP">{patient?.no_hp ? formatHp(patient.no_hp) : ""}</Baris>
          </tbody>
        </table>
        <table className="w-full self-start">
          <tbody>
            <Baris label="Tgl. permintaan">{formatTanggalWaktu(order.tgl_permintaan)}</Baris>
            <Baris label="Sumber permintaan">
              {aps ? PENGIRIM_APS : metaSumber(order.sumber_permintaan).label}
            </Baris>
            {aps ? null : <Baris label="Dokter pengirim">{order.pengirim_nama}</Baris>}
            {aps && !order.asal_ruang ? null : <Baris label="Asal">{order.asal_ruang}</Baris>}
            {pengantar ? (
              <>
                <Baris label="Faskes perujuk">
                  {gabung(
                    order.nama_faskes_perujuk,
                    order.asal_perujuk ? labelAsalPerujuk(order.asal_perujuk) : ""
                  )}
                </Baris>
                <Baris label="Surat pengantar">
                  {gabung(
                    order.nomor_surat,
                    order.tanggal_surat ? formatTanggal(order.tanggal_surat) : ""
                  )}
                </Baris>
              </>
            ) : null}
            <Baris label="Penjamin">
              {gabung(
                LABEL_PENJAMIN[order.penjamin || "umum"] || order.penjamin,
                order.penjamin === "bpjs" ? LABEL_LAYANAN_BPJS[order.jenis_layanan_bpjs] : "",
                order.penjamin === "fktp_mitra" ? order.fktp_mitra_nama : ""
              )}
            </Baris>
            <Baris label="Prioritas">{labelPrioritas(order.prioritas)}</Baris>
          </tbody>
        </table>
      </div>

      <Bagian judul={aps ? "Alasan / keperluan pemeriksaan" : "Data klinis"}>
        <table className="w-full">
          <tbody>
            {order.anamnesis ? <Baris label="Anamnesis">{order.anamnesis}</Baris> : null}
            <Baris label={aps ? "Keperluan" : "Diagnosis klinis"}>{order.diagnosis_klinis}</Baris>
            {order.diagnosis_icd10_kode ? (
              <Baris label="ICD-10">
                {gabung(order.diagnosis_icd10_kode, order.diagnosis_icd10_display)}
              </Baris>
            ) : null}
            {order.obat_dikonsumsi || info.tanyaObat ? (
              <Baris label="Obat dikonsumsi">
                {gabung(order.obat_dikonsumsi || "Belum dicatat", order.lama_konsumsi_obat)}
              </Baris>
            ) : null}
            {order.info_tambahan ? (
              <Baris label="Info tambahan">{order.info_tambahan}</Baris>
            ) : null}
          </tbody>
        </table>
      </Bagian>

      <Bagian judul={`Pemeriksaan yang diminta (${items.length})`}>
        {paket.length ? (
          <p className="mb-1">
            Paket: <b>{paket.join(", ")}</b>
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-x-5 gap-y-2">
          {perBagian(items).map(([bagian, daftar]) => (
            <div key={bagian} className="break-inside-avoid">
              <p className="font-bold">{bagian}</p>
              <ol className="list-decimal pl-5">
                {daftar.map((it) => (
                  <li key={it.id}>{it.test_nama}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Bagian>

      <Bagian judul="Spesimen">
        <table className="w-full">
          <tbody>
            <Baris label="Jenis spesimen">{spesimen.join(", ")}</Baris>
            <Baris label="Lokasi pengambilan">{order.lokasi_pengambilan}</Baris>
            <Baris label="Diterima lab">
              {info.terima ? (
                gabung(formatTanggalWaktu(info.terima.waktu), info.terima.oleh)
              ) : (
                <span className="font-normal">
                  Tgl/jam .................................... oleh ........................................
                </span>
              )}
            </Baris>
          </tbody>
        </table>
      </Bagian>

      {pernyataan ? (
        <Bagian judul="Pernyataan pemohon">
          <p>&ldquo;{pernyataan}&rdquo;</p>
          <p className="mt-1">
            Disetujui oleh <b>{order.nama_pasien}</b>, dicatat petugas{" "}
            <b>{order.aps_pernyataan_oleh || info.petugas}</b>
            {order.aps_pernyataan_waktu
              ? ` pada ${formatTanggalWaktu(order.aps_pernyataan_waktu)}`
              : ""}
            .
          </p>
        </Bagian>
      ) : null}

      <div className="mt-5 flex break-inside-avoid items-center gap-3 border-t border-black pt-2">
        <QrVerifikasi
          className="h-[26mm] w-[26mm] shrink-0"
          teks={tautan}
          alt="QR verifikasi formulir permintaan"
        />
        <div>
          <p>
            Petugas pendaftaran: <b>{info.petugas || "—"}</b>
          </p>
          <p className="mt-1">
            Dokumen elektronik, tanpa tanda tangan basah. Pindai QR untuk memeriksa keaslian
            formulir ini.
          </p>
        </div>
      </div>
    </div>
  );
}
