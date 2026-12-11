import { useMemo } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { tanggalLahirUsia } from "@/lib/waktu";
import { rupiah } from "@/lib/format";
import { namaBersapaan } from "@/lib/pasien";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { metaPcare } from "@/lib/pcare";
import { jumlahLabel, tanpaSpesimen } from "@/lib/spesimen";

const BIAYA_KOSONG = { total: 0, paket: [], satuan: { jumlah: 0, total: 0 } };

/** Ringkasan order sebelum disimpan. */
export function OrderSummary({
  patient,
  pasienBaru = null,
  form,
  tes,
  biaya = BIAYA_KOSONG,
  volume,
  onVolume,
  kurang,
  onSave,
  saving,
  pcare = null,
  fktpNama = "",
}) {
  const spesimen = useMemo(() => {
    const map = new Map();
    tes.forEach((t) => {
      const sp = t.jenis_spesimen || "Lainnya";
      if (!map.has(sp)) map.set(sp, []);
      map.get(sp).push(t);
    });
    return [...map.entries()];
  }, [tes]);

  const konsul = form.sumber_permintaan === "konsul_dokter_jaga";
  const bpjs = form.penjamin === "bpjs";

  /** Total tarif BPJS non kapitasi dari seluruh tes terpilih. */
  const tarifBpjs = useMemo(
    () => tes.reduce((n, t) => n + (Number(t.tarif_bpjs) || 0), 0),
    [tes]
  );
  const tanpaTarifBpjs = tes.filter((t) => !Number(t.tarif_bpjs)).length;

  return (
    <div className="space-y-2.5 rounded border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Ringkasan order
        </p>
        <StatusBadge tone={form.prioritas === "cito" ? "red" : "gray"}>
          {form.prioritas === "cito" ? "Cito" : "Rutin"}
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
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Pasien baru
          </p>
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
              ? "Konsul dokter jaga"
              : form.dokter_pengirim || form.nama_faskes_perujuk || "—"}
          </p>
          <p className="tnum truncate text-muted-foreground">
            {konsul ? "Pemeriksaan ditentukan dokter jaga" : form.pengirim_telp || "—"}
          </p>
        </div>
        <div className="col-span-2">
          <p className="uppercase tracking-wide text-muted-foreground">Asal / lokasi</p>
          <p className="truncate font-semibold">{form.asal_ruang || "—"}</p>
          <p className="truncate text-muted-foreground">{form.lokasi_pengambilan || "—"}</p>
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
                {form.jenis_layanan_bpjs
                  ? ` · ${LABEL_LAYANAN_BPJS[form.jenis_layanan_bpjs]}`
                  : ""}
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

      <div className="border-t border-border pt-2">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {konsul
            ? "Pemeriksaan"
            : `Pemeriksaan · ${tes.length} tes · ${jumlahLabel(spesimen.map(([sp]) => sp))} label`}
        </p>
        {konsul ? (
          <p className="mt-1 text-[12px] text-muted-foreground">
            Pemeriksaan ditentukan dokter jaga saat konsul.
          </p>
        ) : tes.length === 0 ? (
          <p className="mt-1 text-[12px] text-muted-foreground">Belum ada pemeriksaan dipilih.</p>
        ) : (
          <div className="mt-1 space-y-1.5">
            {spesimen.map(([sp, daftar]) => (
              <div key={sp}>
                <p className="text-[11px] font-semibold text-teal-800">{sp}</p>
                <ul className="space-y-1">
                  {daftar.map((t) => (
                    <li key={t.kode} className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1 truncate text-[11px]">{t.nama}</span>
                      {tanpaSpesimen(sp) ? null : (
                        <Input
                          className="h-6 w-[62px] px-1 text-[11px]"
                          value={volume[t.kode] ?? ""}
                          onChange={(e) => onVolume(t.kode, e.target.value)}
                          placeholder="Vol"
                          aria-label={`Volume spesimen ${t.nama}`}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border pt-2">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total tarif</p>
        {konsul ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Total tarif dihitung setelah konsul dokter jaga.
          </p>
        ) : biaya.paket.length || biaya.satuan.jumlah ? (
          <ul className="mt-1 space-y-0.5 text-[11px]">
            {biaya.paket.map((p) => (
              <li key={p.nama} className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">Paket {p.nama}</span>
                <span className="tnum shrink-0">Rp {rupiah(p.tarif)}</span>
              </li>
            ))}
            {biaya.satuan.jumlah ? (
              <li className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  Tes satuan · {biaya.satuan.jumlah}
                </span>
                <span className="tnum shrink-0">Rp {rupiah(biaya.satuan.total)}</span>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="mt-1 text-[11px] text-muted-foreground">Belum ada pemeriksaan dipilih.</p>
        )}
        {konsul ? null : (
          <div className="mt-1 flex items-baseline justify-between border-t border-dashed border-border pt-1">
            <span className="text-[11px] font-semibold text-foreground">Total</span>
            <span className="tnum text-[14px] font-bold text-foreground">
              Rp {rupiah(biaya.total)}
            </span>
          </div>
        )}
      </div>

      {bpjs && !konsul ? (
        <div className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-wide text-emerald-800">
            Total tarif BPJS (non kapitasi)
          </p>
          <p className="tnum text-[14px] font-bold text-emerald-900">
            Rp {rupiah(tarifBpjs)}
          </p>
          <p className="text-[10px] text-emerald-800">
            {tes.length} tes
            {tanpaTarifBpjs ? ` · ${tanpaTarifBpjs} tes tanpa tarif BPJS` : ""}
          </p>
        </div>
      ) : null}

      {kurang.length ? (
        <p className="rounded border border-yellow-300 bg-yellow-50 px-2 py-1 text-[11px] text-yellow-900">
          Lengkapi: {kurang.join(", ")}
        </p>
      ) : null}

      <Button className="w-full" size="sm" disabled={saving || kurang.length > 0} onClick={onSave}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
        Simpan order
      </Button>
    </div>
  );
}