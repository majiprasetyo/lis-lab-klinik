import { Field, Select } from "@/components/common/Field";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { CekPesertaBpjs } from "@/components/pendaftaran/CekPesertaBpjs";

/** Penjamin order: umum atau BPJS non kapitasi (kerja sama BPJS KC Karawang). */
export function PenjaminBpjsField({
  form,
  set,
  patient = null,
  pcare = null,
  setPcare = () => {},
  onTerapkan = () => {},
  bolehCek = false,
}) {
  const bpjs = form.penjamin === "bpjs";

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {["umum", "bpjs"].map((nilai) => (
          <button
            key={nilai}
            type="button"
            onClick={() => set("penjamin", nilai)}
            className={`h-9 flex-1 rounded border px-3 text-[13px] font-semibold transition-colors ${
              form.penjamin === nilai
                ? "border-primary bg-accent text-accent-foreground"
                : "border-input bg-white text-muted-foreground hover:bg-accent/60"
            }`}
          >
            {nilai === "umum" ? "Umum / mandiri" : "BPJS Kesehatan"}
          </button>
        ))}
      </div>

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
      ) : (
        <p className="text-[12px] text-muted-foreground">
          Pasien membayar sendiri — tarif yang dipakai adalah tarif umum.
        </p>
      )}
    </div>
  );
}