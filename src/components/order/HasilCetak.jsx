import { Fragment, useMemo, useState } from "react";
import "./hasil-cetak.css";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { MEDIA_LAPOR } from "@/lib/hasil";
import { namaBersapaan } from "@/lib/pasien";

function Baris({ label, value, span }) {
  return (
    <>
      <td className="hc-label">{label}</td>
      <td className="hc-titik">:</td>
      <td colSpan={span || 1}>{value || "—"}</td>
    </>
  );
}

function labelMedia(v) {
  return MEDIA_LAPOR.find((m) => m.value === v)?.label || v || "—";
}

function unik(list) {
  return [...new Set(list.filter((v) => v && v !== "—"))];
}

/** Lembar hasil laboratorium A4 siap cetak/unduh. */
export function HasilCetak({ data, job }) {
  const [qrGagal, setQrGagal] = useState(false);
  const items = data?.items;

  const bagian = useMemo(() => {
    const map = new Map();
    (items || []).forEach((it) => {
      const k = it.bagian || "Lain-lain";
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(it);
    });
    return [...map.entries()];
  }, [items]);

  if (!data) return null;

  const { order, patient, setting, specimens, laporan, revisi } = data;

  const validasiTerakhir = items
    .map((i) => i.hasil?.waktu_validasi)
    .filter(Boolean)
    .sort()
    .pop();

  const pemeriksa = unik(items.map((i) => i.hasil?.pemeriksa));
  const verifikator = unik(items.map((i) => i.hasil?.verifikator));
  const validator = unik(items.map((i) => i.hasil?.validator));
  const validatorNama = unik(items.map((i) => i.hasil?.validator_nama));

  const labRujukan = unik(items.map((i) => i.lab_rujukan));

  const tautan =
    job?.token && typeof window !== "undefined"
      ? `${window.location.origin}/verifikasi/${job.token}`
      : "";

  const spesimenUtama = specimens.find((s) => s.waktu_ambil) || specimens[0] || null;

  return (
    <div className="hc-sheet">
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

      <h1 className="hc-judul">HASIL PEMERIKSAAN LABORATORIUM</h1>

      <div className="hc-nolab">
        <span>
          No. Laboratorium: <b>{order.no_lab}</b>
        </span>
        <span>
          Cetak ke-{job?.versi_cetak ?? 1} · {formatTanggalWaktu(job?.waktu_cetak || new Date())}
        </span>
      </div>

      <table className="hc-identitas">
        <tbody>
          <tr>
            <Baris
              label="Nama pasien"
              value={namaBersapaan({
                ...order,
                status_perkawinan: patient?.status_perkawinan || order.status_perkawinan,
              })}
            />
            <Baris label="No. Lab" value={order.no_lab} />
          </tr>
          <tr>
            <Baris label="No. RM" value={order.no_rm} />
            <Baris
              label="Tgl lahir / usia"
              value={`${formatTanggal(order.tgl_lahir)} · ${order.usia_teks || "—"}`}
            />
          </tr>
          <tr>
            <Baris label="NIK" value={patient?.nik} />
            <Baris
              label="Jenis kelamin"
              value={order.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}
            />
          </tr>
          <tr>
            <Baris label="Alamat" value={patient?.alamat} span={4} />
          </tr>
          <tr>
            <Baris label="Dokter pengirim" value={order.pengirim_nama} />
            <Baris label="Asal instansi" value={order.asal_ruang} />
          </tr>
        </tbody>
      </table>

      <table className="hc-hasil">
        <thead>
          <tr>
            <th style={{ width: "30%" }}>Pemeriksaan</th>
            <th style={{ width: "15%" }}>Hasil</th>
            <th style={{ width: "10%" }}>Satuan</th>
            <th style={{ width: "8%" }}>Flag</th>
            <th style={{ width: "22%" }}>Nilai rujukan</th>
            <th style={{ width: "15%" }}>Metode</th>
          </tr>
        </thead>
        <tbody>
          {bagian.map(([namaBagian, daftar]) => (
            <Fragment key={namaBagian}>
              <tr className="hc-bagian">
                <td colSpan={6}>{namaBagian.toUpperCase()}</td>
              </tr>
              {daftar.map((it) => {
                const h = it.hasil;
                const rev = revisi.find(
                  (r) => r.test_kode === it.test_kode && (r.versi_baru || 0) === (h?.versi || 1)
                );
                const flag = h?.flag || "";
                const tebal = flag === "L" || flag === "H" || flag === "LL" || flag === "HH";
                return (
                  <tr key={it.id}>
                    <td>
                      {it.test_nama}
                      {h && h.versi > 1 ? (
                        <span className="hc-revisi">
                          Revisi ke-{h.versi - 1}
                          {rev?.alasan ? ` — ${rev.alasan}` : ""}
                        </span>
                      ) : null}
                    </td>
                    <td className="hc-angka">
                      <span className={h?.is_kritis ? "hc-kritis" : undefined}>{h?.nilai || "—"}</span>
                    </td>
                    <td>{h?.satuan || "—"}</td>
                    <td>
                      <span className={tebal ? "hc-flag-tinggi" : "hc-flag"}>
                        {flag || "—"}
                        {h?.is_kritis ? "*" : ""}
                      </span>
                    </td>
                    <td>{h?.rujukan || "—"}</td>
                    <td>{it.metode || "—"}</td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>

      <div className="hc-info">
        <div>
          <p>
            <b>Spesimen:</b> {spesimenUtama?.jenis_spesimen || "—"}
          </p>
          <p>Diambil: {formatTanggalWaktu(spesimenUtama?.waktu_ambil)}</p>
          <p>Kondisi: {spesimenUtama?.kondisi === "tidak_baik" ? "Tidak baik" : "Baik"}</p>
        </div>
        <div>
          <p>
            <b>Hasil divalidasi:</b> {formatTanggalWaktu(validasiTerakhir)}
          </p>
          <p>
            <b>Laboratorium pemeriksa:</b>{" "}
            {setting?.kop_3 || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta"}
          </p>
          <p>
            <b>Laboratorium rujukan:</b> {labRujukan.length ? labRujukan.join(", ") : "—"}
          </p>
        </div>
      </div>

      {laporan.length || items.some((i) => i.hasil?.catatan) ? (
        <div className="hc-kotak">
          {items
            .filter((i) => i.hasil?.catatan)
            .map((i) => (
              <p key={`c-${i.id}`}>
                Catatan {i.test_nama}: {i.hasil.catatan}
              </p>
            ))}
          {laporan.map((l) => (
            <p key={l.id}>
              *) {l.test_nama} ({l.nilai}) = nilai kritis, sudah dilaporkan kepada{" "}
              {l.penerima_nama}
              {l.penerima_jabatan ? ` (${l.penerima_jabatan})` : ""} pada{" "}
              {formatTanggalWaktu(l.waktu_lapor)} via {labelMedia(l.media)}
            </p>
          ))}
        </div>
      ) : null}

      <div className="hc-ttd">
        <div>
          <p>Pemeriksa</p>
          <p className="hc-ttd-nama">{pemeriksa.join(", ") || "—"}</p>
        </div>
        <div>
          <p>Verifikator</p>
          <p className="hc-ttd-nama">{verifikator.join(", ") || "—"}</p>
        </div>
        <div>
          <p>Validator</p>
          <p className="hc-ttd-nama">{validator.join(", ") || validatorNama.join(", ") || "—"}</p>
        </div>
      </div>

      <footer className="hc-foot">
        <div>
          <p style={{ margin: 0, fontWeight: 700 }}>
            Dokumen ini sah bila terverifikasi di sistem.
          </p>
          <p style={{ margin: 0 }}>
            Pindai QR atau buka <b>/verifikasi/{job?.token || "—"}</b>
          </p>
          <p className="hc-token" style={{ margin: "2px 0 0" }}>
            Kode: {job?.token || "—"}
          </p>
          <p style={{ margin: 0, color: "#555" }}>
            Dicetak oleh {job?.oleh || data.printTerakhir?.dicetak_oleh_email || "—"}
          </p>
        </div>
        {job?.token && !qrGagal ? (
          <img
            className="hc-qr"
            alt={`QR verifikasi ${job.token}`}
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