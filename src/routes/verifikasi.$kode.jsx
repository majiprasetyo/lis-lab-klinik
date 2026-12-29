import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardCheck, ShieldAlert, ShieldCheck } from "lucide-react";
import { verifikasiCetakFn } from "@/lib/server-fns";
import { formatTanggalWaktu, rupiah } from "@/lib/format";
import { labelJenis, labelMetode, metaBayar } from "@/lib/kasir";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/verifikasi/$kode")({
  loader: ({ params }) => verifikasiCetakFn({ data: { kode: params.kode } }),
  component: VerifikasiPage,
  head: () => ({
    meta: [
      { title: "Verifikasi hasil laboratorium · UPTD Labkes Purwakarta" },
      {
        name: "description",
        content:
          "Halaman publik untuk memeriksa keaslian lembar hasil pemeriksaan UPTD Laboratorium Kesehatan Kabupaten Purwakarta.",
      },
    ],
  }),
});

function Baris({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <span className="shrink-0 text-[12.5px] text-slate-500">{label}</span>
      <span className="text-right text-[13px] font-semibold text-slate-900">
        {value}
      </span>
    </div>
  );
}

function VerifikasiPage() {
  const { kode } = Route.useParams();
  const data = Route.useLoaderData();

  const judul =
    data?.jenis === "surat"
      ? "Verifikasi Surat Keterangan"
      : data?.jenis === "kwitansi"
        ? "Verifikasi Kuitansi Pembayaran"
        : data?.jenis === "permintaan"
          ? "Verifikasi Formulir Permintaan"
        : "Verifikasi Keaslian Hasil";

  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-sky-700">
              {judul}
            </p>
            <p className="truncate text-[13px] font-bold text-slate-900">
              UPTD Laboratorium Kesehatan Kabupaten Purwakarta
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
            <ShieldCheck className="h-4 w-4" />
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-4 px-4 pt-5">
        {!data ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <h1 className="mt-3 text-[16px] font-extrabold text-slate-900">
              Kode verifikasi tidak ditemukan
            </h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-600">
              Periksa kembali kode pada lembar hasil. Kode verifikasi hanya
              diterbitkan resmi oleh sistem laboratorium.
            </p>
          </div>
        ) : data.jenis === "kwitansi" ? (
          <VerifikasiKwitansi data={data} />
        ) : data.jenis === "permintaan" ? (
          <VerifikasiPermintaan data={data} />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div
              className={cn(
                "flex items-start gap-3 rounded-xl border px-3.5 py-3",
                data.status === "asli"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-300 bg-amber-50 text-amber-950",
              )}
            >
              {data.status === "asli" ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0">
                <p className="text-[13.5px] font-extrabold leading-snug">
                  {data.status === "asli"
                    ? "ASLI — terdaftar di sistem"
                    : "Telah direvisi, gunakan versi terbaru"}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed opacity-90">
                  {data.status === "asli"
                    ? data.jenis === "surat"
                      ? "Surat ini diterbitkan secara resmi oleh sistem laboratorium."
                      : "Lembar hasil ini sesuai dengan data laboratorium."
                    : `${data.jumlah_revisi} hasil dikoreksi setelah ${
                        data.jenis === "surat" ? "surat" : "lembar"
                      } ini dicetak.`}
                </p>
              </div>
            </div>

            {data.jenis === "surat" ? (
              <div className="mt-3">
                <Baris label="Jenis surat" value={data.judul_surat} />
                <Baris
                  label="Nomor surat"
                  value={<span className="tnum">{data.nomor_surat}</span>}
                />
                <Baris
                  label="No. Laboratorium"
                  value={<span className="tnum">{data.no_lab}</span>}
                />
                <Baris label="Nama" value={data.nama_samaran} />
                <Baris label="Kesimpulan" value={data.kesimpulan} />
                <Baris label="Keperluan" value={data.keperluan || "—"} />
                <Baris label="Penandatangan" value={data.penandatangan_nama} />
                <Baris label="Cetak ke-" value={data.versi_cetak} />
                <Baris
                  label="Waktu terbit"
                  value={formatTanggalWaktu(data.waktu_cetak)}
                />
              </div>
            ) : (
              <div className="mt-3">
                <Baris
                  label="No. Laboratorium"
                  value={<span className="tnum">{data.no_lab}</span>}
                />
                <Baris label="Nama pasien" value={data.nama_samaran} />
                <Baris
                  label="Tanggal validasi"
                  value={formatTanggalWaktu(data.waktu_validasi)}
                />
                <Baris label="Validator" value={data.validator_nama} />
                <Baris
                  label="Jenis lembar"
                  value={
                    data.lembar === "sementara"
                      ? "Hasil sementara"
                      : "Hasil akhir"
                  }
                />
                <Baris label="Cetak ke-" value={data.versi_cetak} />
                <Baris
                  label="Waktu cetak"
                  value={formatTanggalWaktu(data.waktu_cetak)}
                />
                {data.lembar === "sementara" ? (
                  <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-950">
                    {data.waktu_akhir
                      ? `Lembar ini HASIL SEMENTARA. Hasil akhir sudah terbit pada ${formatTanggalWaktu(
                          data.waktu_akhir,
                        )} — gunakan lembar hasil akhir.`
                      : "Lembar ini HASIL SEMENTARA: sebagian pemeriksaan masih dalam proses. Hasil akhir akan diterbitkan setelah seluruh pemeriksaan divalidasi."}
                  </p>
                ) : null}
              </div>
            )}

            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-600">
              Halaman ini hanya menampilkan status keaslian. Nilai hasil
              pemeriksaan tidak ditampilkan dan hanya dapat diperoleh dari
              petugas laboratorium.
            </p>
          </div>
        )}

        {/* Formulir permintaan dipegang sebelum layanan selesai: belum waktunya survei. */}
        {data && data.jenis !== "permintaan" ? (
          <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-bold text-slate-900">
                  Bantu kami meningkatkan pelayanan (±30 detik)
                </p>
                <p className="mt-0.5 text-[12px] text-slate-600">
                  Isi Survei Kepuasan Masyarakat (SKM) — profil dasar kunjungan
                  Anda terisi otomatis.
                </p>
                <Link
                  to="/skm"
                  search={{ k: kode, s: "verifikasi", mode: "" }}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-[12.5px] font-semibold text-white shadow-sm transition-colors hover:bg-sky-800"
                >
                  Isi Survei Kepuasan →
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        <p className="pt-1 text-center text-[11px] text-slate-400">
          Pemerintah Kabupaten Purwakarta · Dinas Kesehatan
        </p>
      </div>
    </main>
  );
}

function VerifikasiPermintaan({ data }) {
  const asli = data.status === "asli";
  const Ikon = asli ? ShieldCheck : ShieldAlert;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div
        className={cn(
          "flex items-start gap-3 rounded-xl border px-3.5 py-3",
          asli
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-300 bg-red-50 text-red-900",
        )}
      >
        <Ikon
          className={cn(
            "mt-0.5 h-5 w-5 shrink-0",
            asli ? "text-emerald-600" : "text-red-600",
          )}
        />
        <div className="min-w-0">
          <p className="text-[13.5px] font-extrabold leading-snug">
            {asli
              ? "ASLI — terdaftar di sistem"
              : "DIBATALKAN — permintaan tidak berlaku"}
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed opacity-90">
            Cocokkan data di bawah dengan formulir yang Anda pegang.
          </p>
        </div>
      </div>
      <div className="mt-3">
        <Baris
          label="No. Laboratorium"
          value={<span className="tnum">{data.no_lab}</span>}
        />
        <Baris label="Nama pasien" value={data.nama_samaran} />
        <Baris
          label="Waktu permintaan"
          value={formatTanggalWaktu(data.waktu_permintaan)}
        />
        <Baris label="Jumlah pemeriksaan" value={data.jumlah_tes} />
        <Baris label="Petugas pendaftaran" value={data.petugas || "—"} />
        {data.pernyataan ? (
          <Baris
            label="Persetujuan pemohon"
            value={`Dicatat ${formatTanggalWaktu(data.pernyataan_waktu)} oleh ${data.pernyataan_oleh}`}
          />
        ) : null}
      </div>
      <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-600">
        Halaman ini hanya menampilkan data untuk mencocokkan keaslian. Jenis
        pemeriksaan dan hasilnya tidak ditampilkan.
      </p>
    </div>
  );
}

function VerifikasiKwitansi({ data }) {
  const asli = data.status === "asli";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div
        className={cn(
          "flex items-start gap-3 rounded-xl border px-3.5 py-3",
          asli
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-300 bg-red-50 text-red-900",
        )}
      >
        {asli ? (
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        )}
        <div className="min-w-0">
          <p className="text-[13.5px] font-extrabold leading-snug">
            {asli
              ? "ASLI — terdaftar di sistem kasir"
              : "DIBATALKAN — kuitansi tidak berlaku"}
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed opacity-90">
            {asli
              ? "Cocokkan nomor dan total di bawah dengan kuitansi yang Anda pegang. Bila berbeda, kuitansi telah diubah."
              : `Pembayaran ini dibatalkan${
                  data.batal_waktu
                    ? ` pada ${formatTanggalWaktu(data.batal_waktu)}`
                    : ""
                }. Jangan diterima sebagai bukti pembayaran.`}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <Baris
          label="No. kuitansi"
          value={<span className="tnum">{data.no_kwitansi}</span>}
        />
        <Baris
          label="No. Laboratorium"
          value={<span className="tnum">{data.no_lab}</span>}
        />
        <Baris label="Nama" value={data.nama_samaran} />
        <Baris
          label="Tanggal bayar"
          value={formatTanggalWaktu(data.waktu_bayar)}
        />
        <Baris
          label="Total"
          value={
            <span className="tnum text-[15px] font-extrabold text-sky-800">
              Rp {rupiah(data.total)}
            </span>
          }
        />
        <Baris label="Status" value={metaBayar(data.status_bayar).label} />
        <Baris
          label="Pembayaran"
          value={`${labelJenis(data.jenis_bayar)}${
            data.metode ? ` · ${labelMetode(data.metode)}` : ""
          }`}
        />
        <Baris
          label="Jumlah cetak"
          value={`${data.jumlah_cetak || 0}× (asli + salinan)`}
        />
      </div>
      <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-600">
        Halaman ini hanya menampilkan data untuk mencocokkan keaslian. Rincian
        pemeriksaan tidak ditampilkan.
      </p>
    </div>
  );
}
