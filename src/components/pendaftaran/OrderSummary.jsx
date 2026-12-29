import { useMemo } from "react";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { tanggalLahirUsia } from "@/lib/waktu";
import { rupiah } from "@/lib/format";
import { namaBersapaan } from "@/lib/pasien";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { metaPcare } from "@/lib/pcare";
import { labelTujuanSurat } from "@/lib/tujuan-surat";
import { lompatKeIsian } from "@/lib/lompat-isian";
import { cn } from "@/lib/utils";

const BIAYA_KOSONG = { total: 0, paket: [], satuan: { jumlah: 0, total: 0 }, tanpaTarif: [] };

/** Ringkasan order sebelum disimpan. */
export function OrderSummary({
  patient,
  pasienBaru = null,
  form,
  tes,
  biaya = BIAYA_KOSONG,
  kurang,
  onSave,
  saving,
  pcare = null,
  fktpNama = "",
}) {
  const konsul = form.sumber_permintaan === "konsul_dokter_jaga";
  const aps = form.sumber_permintaan === "aps";
  const bpjs = form.penjamin === "bpjs";

  /** Total tarif BPJS non kapitasi dari seluruh tes terpilih. */
  const tarifBpjs = useMemo(() => tes.reduce((n, t) => n + (Number(t.tarif_bpjs) || 0), 0), [tes]);
  const tanpaTarifBpjs = tes.filter((t) => !Number(t.tarif_bpjs)).length;

  return (
    <div className="space-y-2.5 rounded border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Ringkasan order
        </p>
        <StatusBadge tone={form.prioritas === "cito" ? "red" : "gray"}>
          {form.prioritas === "cito" ? "CITO" : "Rutin"}
        </StatusBadge>
      </div>

      <div className="rounded border border-dashed border-border px-2 py-1.5">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">No. lab</p>
        <p className="tnum text-[13px] font-bold">Otomatis saat disimpan</p>
      </div>

      {patient ? (
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Pasien</p>
          <p className="truncate text-[13px] font-bold">{namaBersapaan(patient)}</p>
          <p className="tnum text-[11px] text-muted-foreground">
            {patient.no_rm} · {tanggalLahirUsia(patient.tgl_lahir)}
          </p>
        </div>
      ) : pasienBaru?.nama ? (
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Pasien baru</p>
          <p className="truncate text-[13px] font-bold">
            {namaBersapaan({ ...pasienBaru, status_perkawinan: "" })}
          </p>
          <p className="tnum text-[11px] text-muted-foreground">
            No. RM otomatis · {tanggalLahirUsia(pasienBaru.tgl_lahir)}
          </p>
        </div>
      ) : (
        <p className="rounded border border-dashed border-border px-2 py-1.5 text-[12px] text-muted-foreground">
          Pasien belum dipilih.
        </p>
      )}

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
        <div className="col-span-2">
          <p className="uppercase tracking-wide text-muted-foreground">
            {konsul ? "Sumber permintaan" : "Pengirim"}
          </p>
          <p className="truncate font-semibold">
            {konsul
              ? "Konsultasi dokter"
              : aps
                ? "Atas permintaan sendiri (APS)"
                : form.dokter_pengirim || form.nama_faskes_perujuk || "Belum diisi"}
          </p>
          <p className="tnum truncate text-muted-foreground">
            {konsul
              ? "Pemeriksaan ditentukan dokter"
              : aps
                ? labelTujuanSurat(form.tujuan_surat) || "Tanpa dokter pengirim"
                : form.pengirim_telp || ""}
          </p>
        </div>
        <div className="col-span-2">
          <p className="uppercase tracking-wide text-muted-foreground">Asal / lokasi</p>
          <p className="truncate font-semibold">{form.asal_ruang || "Belum diisi"}</p>
          {form.lokasi_pengambilan ? (
            <p className="truncate text-muted-foreground">{form.lokasi_pengambilan}</p>
          ) : null}
        </div>
        <div className="col-span-2">
          <p className="uppercase tracking-wide text-muted-foreground">Penjamin</p>
          <p className="truncate font-semibold">
            {bpjs
              ? "BPJS Kesehatan"
              : form.penjamin === "fktp_mitra"
                ? "FKTP mitra"
                : "Umum / mandiri"}
          </p>
          {form.penjamin === "fktp_mitra" ? (
            <p className="truncate text-muted-foreground">
              {fktpNama || "FKTP belum dipilih"}
              {form.no_rujukan ? ` · rujukan ${form.no_rujukan}` : ""}
            </p>
          ) : null}
          {bpjs ? (
            <>
              <p className="tnum truncate text-muted-foreground">
                {form.no_kartu_bpjs || "No. kartu belum diisi"}
                {form.jenis_layanan_bpjs ? ` · ${LABEL_LAYANAN_BPJS[form.jenis_layanan_bpjs]}` : ""}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <StatusBadge tone={metaPcare(pcare?.status).tone}>
                  {metaPcare(pcare?.status).label}
                </StatusBadge>
                {pcare?.faskes ? (
                  <span className="truncate text-[10px] text-muted-foreground">
                    FKTP {pcare.faskes}
                  </span>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Daftar tes & total ada di panel Terpilih; di sini hanya catatan untuk konsultasi dokter. */}
      {konsul ? (
        <div className="border-t border-border pt-2">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Pemeriksaan</p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Pemeriksaan dan tarif ditentukan setelah konsultasi dokter.
          </p>
        </div>
      ) : null}

      {!bpjs && !konsul && biaya.tanpaTarif?.length ? (
        <div
          role="status"
          className="flex gap-1.5 rounded border border-yellow-300 bg-yellow-50 px-2 py-1.5 text-[11px] text-yellow-900"
        >
          <AlertTriangle className="mt-[1px] h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">
              {biaya.tanpaTarif.length} tes belum punya tarif umum:
            </span>{" "}
            {biaya.tanpaTarif.join(", ")}. Total di atas belum termasuk tes ini. Atur tarifnya di
            master pemeriksaan sebelum pasien membayar.
          </p>
        </div>
      ) : null}

      {bpjs && !konsul ? (
        <div className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-wide text-emerald-800">
            Total tarif BPJS (non kapitasi)
          </p>
          <p className="tnum text-[14px] font-bold text-emerald-900">Rp {rupiah(tarifBpjs)}</p>
          <p className="text-[10px] text-emerald-800">
            {tes.length} tes
            {tanpaTarifBpjs ? ` · ${tanpaTarifBpjs} tes tanpa tarif BPJS` : ""}
          </p>
        </div>
      ) : null}

      {kurang.length ? (
        <div className="rounded border border-yellow-300 bg-yellow-50 px-2 py-1.5 text-[11px] text-yellow-900">
          <p className="mb-1 font-semibold">
            Belum lengkap ({kurang.length}). Klik untuk ke isian:
          </p>
          <ul className="flex flex-wrap gap-1">
            {kurang.map((k) => (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => lompatKeIsian(k)}
                  className="rounded border border-yellow-400 bg-white px-1.5 py-0.5 font-medium hover:bg-yellow-100"
                >
                  {k}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Button
        className={cn("w-full", form.prioritas === "cito" && "bg-red-600 hover:bg-red-700")}
        size="sm"
        disabled={saving}
        onClick={onSave}
        title="Simpan order (Ctrl+Enter)"
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Save className="h-3.5 w-3.5" />
        )}
        Simpan order{form.prioritas === "cito" ? " · CITO" : ""}
      </Button>
    </div>
  );
}
