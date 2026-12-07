import { Field, Input, Select } from "@/components/common/Field";
import { DiagnosisIcdFields } from "@/components/order/DiagnosisIcdFields";
import { SuratPengantarFields } from "@/components/pendaftaran/SuratPengantarFields";
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { DIAGNOSIS_CEPAT } from "@/lib/diagnosis-cepat";
import { LOKASI_SAMPEL_KIRIMAN } from "@/lib/quicktext";
import { cn } from "@/lib/utils";

const TIDAK_TERCANTUM = "Tidak tercantum di pengantar";

/** Isian formulir permintaan pemeriksaan jalur surat pengantar (MI 2 butir c–n). */
export function DataKlinisForm({ form, set, dokter = [], saranAsal = [] }) {
  const tidakTercantum = form.diagnosis_klinis === TIDAK_TERCANTUM;
  const sampelKiriman = form.lokasi_pengambilan === LOKASI_SAMPEL_KIRIMAN;

  /** Pilih diagnosis cepat sekaligus isi saran obat & lama konsumsi (masih dapat diubah). */
  function pilihCepat(t) {
    set("diagnosis_klinis", t.teks);
    if (t.obat) set("obat_dikonsumsi", t.obat);
    if (t.lama) set("lama_konsumsi_obat", t.lama);
  }

  /** Diagnosis tidak tercantum: isi teks baku dan tandai pengantar perlu klarifikasi. */
  function toggleTidakTercantum(checked) {
    if (checked) {
      set("diagnosis_klinis", TIDAK_TERCANTUM);
      set("pengantar_klarifikasi", true);
    } else if (tidakTercantum) {
      set("diagnosis_klinis", "");
    }
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded border border-dashed border-border bg-muted/30 p-3 md:col-span-2">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Surat pengantar dari fasyankes / dokter
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <SuratPengantarFields form={form} set={set} />
        </div>
      </div>

      <div className="md:col-span-2">
        <Field label="Diagnosis klinis" required>
          <QuickTextInput
            kunci="order.diagnosis_klinis"
            value={form.diagnosis_klinis}
            onChange={(v) => set("diagnosis_klinis", v)}
            placeholder="mis. Demam tifoid, anemia"
          />
        </Field>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground">Diagnosis cepat:</span>
          {DIAGNOSIS_CEPAT.map((t) => (
            <button
              key={t.teks}
              type="button"
              onClick={() => pilihCepat(t)}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                form.diagnosis_klinis === t.teks
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-white text-muted-foreground hover:border-primary/50 hover:text-foreground"
              )}
            >
              {t.teks}
            </button>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-foreground">
          <input
            type="checkbox"
            checked={tidakTercantum}
            onChange={(e) => toggleTidakTercantum(e.target.checked)}
            className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
          />
          Tidak tercantum di pengantar
        </label>
        {tidakTercantum ? (
          <p className="mt-1 text-[11px] text-orange-800">
            Pengantar otomatis ditandai perlu klarifikasi — order tidak dapat masuk sampling
            sebelum hasil klarifikasi diisi pada detail order.
          </p>
        ) : null}
      </div>
      <div className="rounded border border-dashed border-border bg-muted/30 p-3 md:col-span-2">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Diagnosis ICD-10 · wajib untuk SATUSEHAT
        </p>
        <DiagnosisIcdFields nilai={form} onUbah={set} />
      </div>
      <Field label="Obat yang dikonsumsi" hint="Opsional — dapat diubah">
        <QuickTextInput
          kunci="order.obat_dikonsumsi"
          value={form.obat_dikonsumsi}
          onChange={(v) => set("obat_dikonsumsi", v)}
          placeholder="Isi bila tertulis di pengantar atau disebutkan pasien"
        />
      </Field>
      <Field label="Lama konsumsi obat" hint="Opsional — dapat diubah">
        <QuickTextInput
          kunci="order.lama_konsumsi_obat"
          value={form.lama_konsumsi_obat}
          onChange={(v) => set("lama_konsumsi_obat", v)}
          placeholder="Isi bila tertulis di pengantar atau disebutkan pasien"
        />
      </Field>
      <Field
        label="Dokter penanggung jawab"
        hint="Wajib untuk pengiriman SATUSEHAT (Encounter.participant)"
        className="md:col-span-2"
      >
        <Select
          value={form.dokter_pj_staff_id || ""}
          onChange={(e) => set("dokter_pj_staff_id", e.target.value)}
        >
          <option value="">— Belum dipilih —</option>
          {dokter.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nama}
              {d.no_str ? ` · STR ${d.no_str}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Asal ruang / instansi"
        required
        hint="Terisi otomatis dari asal perujuk & nama faskes — boleh diubah"
      >
        <QuickTextInput
          kunci="order.asal_ruang"
          value={form.asal_ruang}
          onChange={(v) => set("asal_ruang", v)}
          saran={saranAsal}
          placeholder="mis. Puskesmas Munjuljaya"
        />
      </Field>
      <Field label="Lokasi pengambilan sampel" required>
        <QuickTextInput
          kunci="order.lokasi_pengambilan"
          value={form.lokasi_pengambilan}
          onChange={(v) => set("lokasi_pengambilan", v)}
          placeholder="mis. Ruang Sampling Labkes"
        />
      </Field>
      {sampelKiriman ? (
        <div className="rounded border border-dashed border-border bg-muted/30 p-3 md:col-span-2">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            Sampel diambil di faskes perujuk
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Waktu pengambilan sampel" required>
              <Input
                type="datetime-local"
                value={form.waktu_ambil_luar || ""}
                onChange={(e) => set("waktu_ambil_luar", e.target.value)}
              />
            </Field>
            <Field label="Nama pengambil di faskes perujuk" required>
              <Input
                value={form.pengambil_luar || ""}
                onChange={(e) => set("pengambil_luar", e.target.value)}
                placeholder="mis. Perawat Rina — Puskesmas Munjuljaya"
              />
            </Field>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Waktu & nama pengambil ini dicatat pada data spesimen (lokasi dan waktu pengambilan).
          </p>
        </div>
      ) : null}
      <Field label="Prioritas" required>
        <select
          className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
          value={form.prioritas}
          onChange={(e) => set("prioritas", e.target.value)}
        >
          <option value="rutin">Rutin</option>
          <option value="cito">Cito</option>
        </select>
      </Field>
      <Field label="Info tambahan" className="md:col-span-2">
        <QuickTextTextarea
          kunci="order.info_tambahan"
          rows={2}
          value={form.info_tambahan}
          onChange={(v) => set("info_tambahan", v)}
          placeholder="Catatan khusus, kondisi pasien, dsb. (opsional)"
        />
      </Field>
    </div>
  );
}