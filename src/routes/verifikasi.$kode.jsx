import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { verifikasiCetakFn } from "@/lib/server-fns";
import { formatTanggalWaktu } from "@/lib/format";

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
    <div className="flex justify-between gap-3 border-b border-border py-1.5 last:border-0">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      <span className="text-right text-[13px] font-semibold">{value}</span>
    </div>
  );
}

function VerifikasiPage() {
  const data = Route.useLoaderData();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col justify-center px-4 py-10">
      <div className="mb-4 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          UPTD Laboratorium Kesehatan
        </p>
        <p className="text-[12px] text-muted-foreground">Kabupaten Purwakarta</p>
        <h1 className="mt-2 text-lg font-bold">
          {data?.jenis === "surat"
            ? "Verifikasi surat keterangan"
            : "Verifikasi keaslian hasil"}
        </h1>
      </div>

      {!data ? (
        <div className="rounded border border-border bg-card p-5 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-red-600" />
          <p className="mt-2 text-[14px] font-bold">Kode verifikasi tidak ditemukan</p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Periksa kembali kode pada lembar hasil. Kode hanya terbit dari sistem laboratorium.
          </p>
        </div>
      ) : (
        <div className="rounded border border-border bg-card p-5">
          <div
            className={
              "flex items-center gap-2 rounded border px-3 py-2 " +
              (data.status === "asli"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-yellow-300 bg-yellow-50 text-yellow-900")
            }
          >
            {data.status === "asli" ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <ShieldAlert className="h-5 w-5" />
            )}
            <div>
              <p className="text-[13px] font-bold">
                {data.status === "asli"
                  ? "ASLI — terdaftar di sistem"
                  : "Telah direvisi, gunakan versi terbaru"}
              </p>
              <p className="text-[11px]">
                {data.status === "asli"
                  ? data.jenis === "surat"
                    ? "Surat ini diterbitkan oleh sistem laboratorium."
                    : "Lembar hasil ini sesuai dengan data laboratorium."
                  : `${data.jumlah_revisi} hasil dikoreksi setelah ${data.jenis === "surat" ? "surat" : "lembar"} ini dicetak.`}
              </p>
            </div>
          </div>

          {data.jenis === "surat" ? (
            <div className="mt-3">
              <Baris label="Jenis surat" value={data.judul_surat} />
              <Baris label="Nomor surat" value={<span className="tnum">{data.nomor_surat}</span>} />
              <Baris label="No. Laboratorium" value={<span className="tnum">{data.no_lab}</span>} />
              <Baris label="Nama" value={data.nama_samaran} />
              <Baris label="Kesimpulan" value={data.kesimpulan} />
              <Baris label="Keperluan" value={data.keperluan || "—"} />
              <Baris label="Penandatangan" value={data.penandatangan_nama} />
              <Baris label="Cetak ke-" value={data.versi_cetak} />
              <Baris label="Waktu terbit" value={formatTanggalWaktu(data.waktu_cetak)} />
            </div>
          ) : (
            <div className="mt-3">
              <Baris label="No. Laboratorium" value={<span className="tnum">{data.no_lab}</span>} />
              <Baris label="Nama pasien" value={data.nama_samaran} />
              <Baris label="Tanggal validasi" value={formatTanggalWaktu(data.waktu_validasi)} />
              <Baris label="Validator" value={data.validator_nama} />
              <Baris label="Cetak ke-" value={data.versi_cetak} />
              <Baris label="Waktu cetak" value={formatTanggalWaktu(data.waktu_cetak)} />
            </div>
          )}

          <p className="mt-3 text-[11px] leading-snug text-muted-foreground">
            Halaman ini hanya menampilkan status keaslian. Nilai hasil pemeriksaan tidak
            ditampilkan dan hanya dapat diperoleh dari petugas laboratorium.
          </p>
        </div>
      )}

      <p className="mt-4 text-center text-[10px] text-muted-foreground">
        Pemerintah Kabupaten Purwakarta · Dinas Kesehatan
      </p>
    </main>
  );
}