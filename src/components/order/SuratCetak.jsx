import { useState } from "react";
import "./hasil-cetak.css";
import "./surat.css";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { namaBersapaan } from "@/lib/pasien";
import { itemDasarSurat, JENIS_SURAT, kesimpulanButaWarna } from "@/lib/surat";

function Baris({ label, value }) {
  return (
    <tr>
      <td className="skbn-label">{label}</td>
      <td className="hc-titik">:</td>
      <td>{value || "—"}</td>
    </tr>
  );
}

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

/** "9 Desember 2026" (zona Jakarta). */
function tanggalPanjang(iso) {
  const d = iso ? new Date(iso) : new Date();
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(d)
    .split("-");
  return `${Number(p[2])} ${BULAN[Number(p[1]) - 1]} ${p[0]}`;
}

function TabelParameter({ parameter, lengkap }) {
  return (
    <table className="hc-hasil skbn-hasil">
      <thead>
        <tr>
          <th style={{ width: "6%" }}>No</th>
          <th style={{ width: lengkap ? "34%" : "44%" }}>Pemeriksaan</th>
          <th style={{ width: "20%" }}>Hasil</th>
          {lengkap ? <th style={{ width: "10%" }}>Satuan</th> : null}
          {lengkap ? <th style={{ width: "30%" }}>Nilai rujukan</th> : <th style={{ width: "30%" }}>Metode</th>}
        </tr>
      </thead>
      <tbody>
        {parameter.map((p, i) => (
          <tr key={p.test_kode || i}>
            <td style={{ textAlign: "center" }}>{i + 1}</td>
            <td>{p.test_nama}</td>
            <td>
              <b>{p.nilai || "—"}</b>
            </td>
            {lengkap ? <td>{p.satuan || "—"}</td> : null}
            <td>{(lengkap ? p.rujukan : p.metode) || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Lembar surat keterangan A4 (bebas narkoba / sehat jasmani / buta warna).
 * `surat` = rekaman SuratKeterangan yang sudah terbit, atau draf pratinjau (tanpa token).
 */
export function SuratCetak({ data, jenis, surat }) {
  const [qrGagal, setQrGagal] = useState(false);
  if (!data) return null;
  const k = JENIS_SURAT[jenis] || JENIS_SURAT.bebas_narkoba;

  const { order, patient, setting, specimens } = data;
  const panel = data.items.filter((it) => itemDasarSurat(it, jenis));
  const parameter = surat?.parameter?.length
    ? surat.parameter
    : panel.map((it) => ({
        test_kode: it.test_kode,
        test_nama: it.test_nama,
        nilai: it.hasil?.nilai,
        satuan: it.hasil?.satuan,
        rujukan: it.hasil?.rujukan,
        metode: it.metode,
      }));
  const tanggalPeriksa =
    surat?.tanggal_pemeriksaan ||
    panel
      .map((it) => it.hasil?.waktu_validasi)
      .filter(Boolean)
      .sort()
      .pop();

  const spesimen = specimens.find((s) => s.waktu_ambil) || specimens[0] || null;
  const token = surat?.token_verifikasi || "";
  const tautan =
    token && typeof window !== "undefined" ? `${window.location.origin}/verifikasi/${token}` : "";
  const lab = setting?.kop_3 || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta";
  const penandatangan = surat?.penandatangan_nama || "…";
  const ketTtd = surat?.penandatangan_keterangan ? ` (${surat.penandatangan_keterangan})` : "";

  return (
    <div className="hc-sheet skbn-sheet">
      <header className="hc-kop">
        {data.logoUrl ? (
          <img className="hc-logo" src={data.logoUrl} alt="Logo laboratorium" crossOrigin="anonymous" />
        ) : null}
        <div className="hc-kop-teks">
          <p className="hc-kop-1">{setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}</p>
          <p className="hc-kop-2">{setting?.kop_2 || "DINAS KESEHATAN"}</p>
          <p className="hc-kop-3">
            {setting?.kop_3 || "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA"}
          </p>
          {setting?.alamat ? <p className="hc-kop-4">{setting.alamat}</p> : null}
          {setting?.telepon ? <p className="hc-kop-4">{setting.telepon}</p> : null}
        </div>
      </header>
      <div className="hc-garis" />

      {!token ? <div className="skbn-draf">DRAF — BELUM DITERBITKAN</div> : null}

      <h1 className="skbn-judul">{k.judul}</h1>
      <p className="skbn-nomor">Nomor: {surat?.nomor_surat || `…/${k.singkat}/LAB/…/…`}</p>

      <p className="skbn-paragraf">
        Yang bertanda tangan di bawah ini, {penandatangan}
        {ketTtd} pada {lab}, menerangkan {jenis === "bebas_narkoba" ? "bahwa" : "telah melakukan pemeriksaan terhadap"}:
      </p>

      <table className="skbn-identitas">
        <tbody>
          <Baris
            label="Nama"
            value={namaBersapaan({
              ...order,
              status_perkawinan: patient?.status_perkawinan || order.status_perkawinan,
            })}
          />
          <Baris label="NIK" value={patient?.nik} />
          <Baris
            label="Tanggal lahir / usia"
            value={`${formatTanggal(order.tgl_lahir)} · ${order.usia_teks || "—"}`}
          />
          <Baris label="Jenis kelamin" value={order.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"} />
          <Baris label="Alamat" value={patient?.alamat} />
          <Baris label="No. Laboratorium" value={order.no_lab} />
        </tbody>
      </table>

      {jenis === "bebas_narkoba" ? (
        <>
          <p className="skbn-paragraf">
            Telah menjalani pemeriksaan narkotika, psikotropika, dan zat adiktif lainnya (NAPZA)
            dengan spesimen {spesimen?.jenis_spesimen || "urine"} yang diambil pada{" "}
            {formatTanggalWaktu(spesimen?.waktu_ambil)}, dengan hasil sebagai berikut:
          </p>
          <TabelParameter parameter={parameter} />
          <p className="skbn-paragraf">
            Berdasarkan hasil pemeriksaan tersebut, yang bersangkutan dinyatakan{" "}
            <b>TIDAK TERINDIKASI MENGGUNAKAN NARKOBA / NAPZA</b> pada saat pemeriksaan dilakukan.
          </p>
        </>
      ) : null}

      {jenis === "sehat_jasmani" ? (
        <>
          <p className="skbn-paragraf">
            Pemeriksaan kesehatan dilakukan pada {formatTanggal(tanggalPeriksa)} dengan hasil sebagai
            berikut:
          </p>
          <TabelParameter parameter={parameter} lengkap />
          <p className="skbn-paragraf">
            Berdasarkan hasil pemeriksaan tersebut, yang bersangkutan dinyatakan{" "}
            <b>{surat?.kesimpulan || "…"}</b>.
          </p>
          {surat?.catatan ? (
            <p className="skbn-paragraf">
              Catatan dokter: <i>{surat.catatan}</i>
            </p>
          ) : null}
        </>
      ) : null}

      {jenis === "buta_warna" ? (
        <>
          <p className="skbn-paragraf">
            Telah menjalani pemeriksaan penglihatan warna pada {formatTanggal(tanggalPeriksa)} dengan
            hasil sebagai berikut:
          </p>
          <TabelParameter parameter={parameter} />
          <p className="skbn-paragraf">
            Berdasarkan hasil pemeriksaan tersebut, yang bersangkutan dinyatakan{" "}
            <b>{surat?.kesimpulan || kesimpulanButaWarna(parameter)}</b>.
          </p>
        </>
      ) : null}

      <p className="skbn-paragraf">
        Surat keterangan ini dibuat untuk keperluan: <b>{surat?.keperluan || "…"}</b>.
      </p>
      <p className="skbn-paragraf skbn-kecil">
        Surat keterangan ini hanya berlaku untuk keadaan pada saat pemeriksaan dilakukan dan tidak
        dapat dipergunakan untuk keperluan lain selain yang tercantum di atas.
      </p>

      <div className="skbn-ttd">
        <div />
        <div>
          <p>
            {setting?.kota_ttd || "Purwakarta"}, {tanggalPanjang(surat?.waktu_terbit)}
          </p>
          <p>{jenis === "sehat_jasmani" ? "Dokter pemeriksa," : "Yang menerangkan,"}</p>
          <p className="hc-ttd-nama">{penandatangan}</p>
          {surat?.penandatangan_keterangan ? (
            <p className="skbn-kecil">{surat.penandatangan_keterangan}</p>
          ) : null}
        </div>
      </div>

      <footer className="hc-foot">
        <div>
          <p style={{ margin: 0, fontWeight: 700 }}>Dokumen ini sah bila terverifikasi di sistem.</p>
          <p style={{ margin: 0 }}>
            Pindai QR atau buka <b>/verifikasi/{token || "—"}</b>
          </p>
          <p className="hc-token" style={{ margin: "2px 0 0" }}>
            Kode: {token || "—"}
          </p>
          <p style={{ margin: 0, color: "#555" }}>
            Cetak ke-{surat?.versi_cetak ?? "—"} · diterbitkan oleh {surat?.dicetak_oleh_email || "—"}
          </p>
        </div>
        {token && !qrGagal ? (
          <img
            className="hc-qr"
            alt={`QR verifikasi ${token}`}
            crossOrigin="anonymous"
            src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=0&data=${encodeURIComponent(
              tautan
            )}`}
            onError={() => setQrGagal(true)}
          />
        ) : (
          <div className="hc-qr-kosong">{tautan || "QR verifikasi"}</div>
        )}
      </footer>
    </div>
  );
}
