import { MasaBerlakuBadge, StatusBadge } from "@/components/common/StatusBadge";
import { labelAturan, metaStatusQc } from "@/lib/qc";
import { angka } from "@/lib/format";

/** Satu baris input QC harian untuk satu bahan (satu level). */
export function BarisQc({ bahan, test, run, nilai, onChange, disabled, tampilTes }) {
  const pakaiLab =
    bahan.status_lot === "aktif" && Number(bahan.mean_lab) && Number(bahan.sd_lab);
  const mean = Number(pakaiLab ? bahan.mean_lab : bahan.mean_target);
  const sd = Number(pakaiLab ? bahan.sd_lab : bahan.sd_target);
  const meta = run ? metaStatusQc(run.status) : null;

  return (
    <tr className="border-b border-border align-top last:border-0">
      <td className="px-2 py-1.5">
        {tampilTes ? (
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold">{test?.nama || bahan.test_kode}</p>
            <p className="truncate text-[10px] text-muted-foreground">
              {test?.bagian || "—"} · {bahan.alat || "tanpa alat"}
            </p>
          </div>
        ) : null}
      </td>
      <td className="px-2 py-1.5">
        <StatusBadge tone="blue">L{bahan.level}</StatusBadge>
      </td>
      <td className="px-2 py-1.5">
        <p className="tnum text-[11px] font-semibold">{bahan.lot}</p>
        {bahan.tgl_kedaluwarsa ? (
          <MasaBerlakuBadge tanggal={bahan.tgl_kedaluwarsa} label="ED" />
        ) : null}
      </td>
      <td className="tnum px-2 py-1.5 text-[11px]">
        <p className="font-semibold">
          {angka(mean, 2)} ± {angka(sd, 2)}
        </p>
        <p className="text-[10px] text-muted-foreground">
          {pakaiLab ? "mean/SD lab" : "mean/SD target"}
        </p>
      </td>
      <td className="px-2 py-1.5">
        <input
          type="number"
          step="any"
          value={nilai?.nilai ?? ""}
          disabled={disabled}
          onChange={(e) => onChange({ nilai: e.target.value })}
          className="tnum h-8 w-24 rounded border border-input bg-white px-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
          placeholder="nilai"
        />
        <input
          type="text"
          value={nilai?.catatan ?? ""}
          disabled={disabled}
          onChange={(e) => onChange({ catatan: e.target.value })}
          className="mt-1 h-7 w-full min-w-[120px] rounded border border-input bg-white px-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
          placeholder="catatan (opsional)"
        />
      </td>
      <td className="px-2 py-1.5">
        {meta ? (
          <div className="space-y-0.5">
            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
            <p className="tnum text-[10px] text-muted-foreground">
              z {run.zscore !== null && run.zscore !== undefined ? run.zscore : "—"}
            </p>
            {(run.aturan_dilanggar || []).length ? (
              <p className="text-[10px] leading-tight text-red-700">
                {(run.aturan_dilanggar || []).map(labelAturan).join("; ")}
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-[11px] text-muted-foreground">Belum diisi</span>
        )}
      </td>
    </tr>
  );
}