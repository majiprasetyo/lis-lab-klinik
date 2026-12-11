import { Field, Input, Select } from "@/components/common/Field";
import { rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { CekPesertaBpjs } from "@/components/pendaftaran/CekPesertaBpjs";
import { programProlanis } from "@/lib/prolanis";

const PILIHAN = [
  ["umum", "Umum / mandiri"],
  ["bpjs", "BPJS Kesehatan"],
  ["fktp_mitra", "FKTP mitra"],
];

/**
 * Penjamin order: umum, BPJS non kapitasi (Prolanis/PRB, skrining), atau FKTP mitra
 * (klinik tanpa lab yang menanggung tes tertentu, ditagihkan per bulan).
 */
export function PenjaminBpjsField({
  form,
  set,
  patient = null,
  pcare = null,
  setPcare = () => {},
  onTerapkan = () => {},
  bolehCek = false,
  fktpList = [],
  cakupan = null,
}) {
  const bpjs = form.penjamin === "bpjs";
  const fktp = form.penjamin === "fktp_mitra";
  const terpilih = fktpList.find((f) => f.id === form.fktp_mitra_id) || null;

  // Peserta (bukan Prolanis/PRB) yang terdaftar di FKTP mitra: tawarkan penjamin FKTP mitra.
  const kodeFaskes = String(pcare?.hasil?.faskes_kode || "").trim().toUpperCase();
  const fktpPeserta =
    kodeFaskes && !programProlanis(pcare?.hasil).ikut
      ? fktpList.find((f) => String(f.kode_faskes || "").trim().toUpperCase() === kodeFaskes)
      : null;
  const tawarFktp = fktpPeserta && !(fktp && form.fktp_mitra_id === fktpPeserta.id);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {PILIHAN.map(([nilai, label]) => (
          <button
            key={nilai}
            type="button"
            onClick={() => set("penjamin", nilai)}
            className={`min-h-9 rounded border px-2 py-1 text-[12px] font-semibold leading-tight transition-colors sm:text-[13px] ${
              form.penjamin === nilai
                ? "border-primary bg-accent text-accent-foreground"
                : "border-input bg-white text-muted-foreground hover:bg-accent/60"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tawarFktp ? (
        <div className="flex items-center justify-between gap-2 rounded border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-[12px] text-orange-900">
          <span>Peserta terdaftar di {fktpPeserta.nama} (FKTP mitra).</span>
          <button
            type="button"
            className="h-7 shrink-0 rounded border border-orange-300 bg-white px-2 text-[11px] font-semibold hover:bg-orange-100"
            onClick={() => {
              set("penjamin", "fktp_mitra");
              set("fktp_mitra_id", fktpPeserta.id);
            }}
          >
            Pakai FKTP mitra
          </button>
        </div>
      ) : null}

      {bpjs ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <CekPesertaBpjs
              form={form}
              set={set}
              patient={patient}
              pcare={pcare}
              setPcare={setPcare}
              onTerapkan={onTerapkan}
              boleh={bolehCek}
            />
          </div>
          <Field
            label="Jenis layanan BPJS"
            required
            hint="Menentukan aturan frekuensi klaim non kapitasi"
            className="sm:col-span-2"
          >
            <Select
              value={form.jenis_layanan_bpjs || ""}
              onChange={(e) => set("jenis_layanan_bpjs", e.target.value)}
            >
              <option value="">— Pilih jenis layanan —</option>
              {Object.entries(LABEL_LAYANAN_BPJS).map(([nilai, label]) => (
                <option key={nilai} value={nilai}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : fktp ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="FKTP mitra" required className="sm:col-span-2">
            <Select
              value={form.fktp_mitra_id || ""}
              onChange={(e) => set("fktp_mitra_id", e.target.value)}
            >
              <option value="">— Pilih FKTP —</option>
              {fktpList.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nama}
                </option>
              ))}
            </Select>
          </Field>
          {!fktpList.length ? (
            <p className="text-[12px] text-amber-800 sm:col-span-2">
              Belum ada FKTP mitra. Admin menambahkannya di Kasir → Master (jenis “FKTP mitra
              BPJS”).
            </p>
          ) : null}
          <Field label="No. rujukan" hint="Opsional">
            <Input
              value={form.no_rujukan || ""}
              onChange={(e) => set("no_rujukan", e.target.value)}
            />
          </Field>
          {terpilih ? (
            <div className="rounded border border-border bg-muted/40 px-2.5 py-2 text-[12px] sm:col-span-2">
              <p>
                Ditanggung {terpilih.nama}:{" "}
                <strong>{cakupan?.namaDicover || "—"}</strong>
              </p>
              {cakupan && (cakupan.totalFktp || cakupan.totalPasien) ? (
                <p className="tnum mt-1">
                  Ditagihkan ke FKTP Rp {rupiah(cakupan.totalFktp)} · Dibayar pasien Rp{" "}
                  {rupiah(cakupan.totalPasien)}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-[12px] text-muted-foreground">
          Pasien membayar sendiri — tarif yang dipakai adalah tarif umum.
        </p>
      )}
    </div>
  );
}