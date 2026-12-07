import { formatTanggal } from "@/lib/format";
import {
  deltaPersen,
  deltaSignifikan,
  hitungFlag,
  pilihanCepat,
  teksHasil,
} from "@/lib/hasil";
import { FlagBadge } from "@/components/hasil/FlagBadge";
import { PilihAlat } from "@/components/common/PilihAlat";
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import { cn } from "@/lib/utils";

/** Nilai hasil sebelumnya + penanda bila selisih > 50% (delta check). */
export function DeltaCell({ item, angkaBaru }) {
  const prev = item.sebelumnya;
  if (!prev) return <span className="text-[11px] text-muted-foreground">—</span>;

  const kualitatif = item.test?.tipe_hasil === "kualitatif";
  const persen = kualitatif ? null : deltaPersen(prev.nilai_angka, angkaBaru);
  const tanda = deltaSignifikan(persen);

  return (
    <div className="space-y-0.5">
      <p className="tnum text-[11px] text-muted-foreground">
        {formatTanggal(prev.waktu_hasil)}
      </p>
      <p className="tnum text-[12px] font-semibold text-foreground">{teksHasil(prev)}</p>
      {persen !== null ? (
        <p
          className={cn(
            "tnum text-[11px] font-semibold",
            tanda ? "text-red-700" : "text-muted-foreground"
          )}
        >
          {persen > 0 ? "+" : ""}
          {persen.toFixed(0)}%{tanda ? " · delta" : ""}
        </p>
      ) : null}
    </div>
  );
}

/** Baris input hasil untuk satu pemeriksaan. */
export function BarisInput({
  item,
  nilai,
  onChange,
  disabled,
  error,
  status,
  instruments = [],
  reagen = [],
}) {
  const test = item.test;
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const opsi = Array.isArray(test?.opsi_hasil) ? test.opsi_hasil.filter(Boolean) : [];
  const chips = kualitatif && !opsi.length ? pilihanCepat(test) : [];

  const kodeTes = test?.kode;
  const opsiReagen = (reagen || []).filter((r) =>
    Array.isArray(r.test_kode) ? r.test_kode.includes(kodeTes) : false
  );
  const lotTersimpan = String(nilai.lot_reagen || "");
  const daftarLot =
    lotTersimpan && !opsiReagen.some((r) => r.no_lot === lotTersimpan)
      ? [...opsiReagen, { id: "__lama", no_lot: lotTersimpan, nama: "nilai lama" }]
      : opsiReagen;
  const preview = hitungFlag({
    test,
    angka: nilai.angka,
    teks: nilai.teks,
    rujukan: item.rujukan,
    kritis: item.kritis,
  });

  return (
    <tr className="border-b border-border align-top last:border-0">
      <td className="px-2.5 py-2">
        <p className="text-[12px] font-semibold text-foreground">{item.test_nama}</p>
        <p className="tnum text-[11px] text-muted-foreground">
          {item.test_kode}
          {item.bagian ? ` · ${item.bagian}` : ""}
        </p>
        {test?.metode ? (
          <p className="text-[10px] text-muted-foreground">Metode: {test.metode}</p>
        ) : null}
        {status ? (
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {status.label}
            {item.hasil?.versi > 1 ? ` · v${item.hasil.versi}` : ""}
          </p>
        ) : null}
      </td>

      <td className="px-2.5 py-2">
        {kualitatif ? (
          <div className="space-y-1">
            {opsi.length ? (
              <select
                value={opsi.includes(String(nilai.teks || "")) ? nilai.teks : ""}
                disabled={disabled}
                onChange={(e) => onChange({ teks: e.target.value })}
                aria-label={`Pilih hasil ${item.test_nama}`}
                className="h-8 w-full min-w-[130px] rounded border border-input bg-white px-1.5 text-[12px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
              >
                <option value="">— Pilih hasil —</option>
                {opsi.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : null}
            <input
              value={nilai.teks || ""}
              disabled={disabled}
              onChange={(e) => onChange({ teks: e.target.value })}
              placeholder={opsi.length ? "Atau ketik manual" : "Nilai / pilih cepat"}
              className="h-8 w-full min-w-[130px] rounded border border-input bg-white px-2 text-[12px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
            />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={nilai.angka ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ angka: e.target.value })}
              placeholder="0"
              className="tnum h-8 w-full min-w-[90px] rounded border border-input bg-white px-2 text-[12px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
            />
            <span className="text-[11px] text-muted-foreground">{item.test?.satuan || ""}</span>
          </div>
        )}

        {kualitatif && chips.length && !disabled ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChange({ teks: c })}
                className={cn(
                  "rounded border px-1.5 py-0.5 text-[11px] font-semibold",
                  nilai.teks === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white hover:bg-muted"
                )}
              >
                {c}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-1 flex items-center gap-1">
          <FlagBadge flag={item.hasil?.status === "divalidasi" ? item.hasil.flag : preview.flag} />
          {item.hasil ? (
            <span className="text-[10px] text-muted-foreground">tersimpan</span>
          ) : null}
        </div>

        {error ? (
          <p className="mt-1 max-w-[220px] text-[11px] font-semibold text-red-700">{error}</p>
        ) : null}
      </td>

      <td className="px-2.5 py-2">
        <p className="tnum text-[11px] text-foreground">
          {item.rujukanTeks || test?.nilai_normal_teks || "—"}
        </p>
        {!item.rujukanTeks && test?.nilai_normal_teks ? (
          <p className="text-[10px] text-muted-foreground">Nilai normal</p>
        ) : null}
        {item.rujukan?.sumber ? (
          <p className="text-[10px] text-muted-foreground">{item.rujukan.sumber}</p>
        ) : null}
      </td>

      <td className="px-2.5 py-2">
        <DeltaCell item={item} angkaBaru={nilai.angka} />
      </td>

      <td className="px-2.5 py-2">
        <QuickTextInput
          ringkas
          kunci="hasil.catatan"
          value={nilai.catatan || ""}
          disabled={disabled}
          onChange={(v) => onChange({ catatan: v })}
          placeholder="Catatan (mis. pengenceran)"
          inputClassName="h-7 w-full min-w-[150px] rounded border border-input bg-white px-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
        />
        <div className="mt-1 flex gap-1">
          <div className="w-full min-w-[70px]">
            <PilihAlat
              compact
              value={nilai.alat || ""}
              disabled={disabled}
              instruments={instruments}
              onChange={(v) => onChange({ alat: v })}
            />
          </div>
          {daftarLot.length ? (
            <select
              value={lotTersimpan}
              disabled={disabled}
              onChange={(e) => onChange({ lot_reagen: e.target.value })}
              className="h-7 w-full min-w-[70px] rounded border border-input bg-white px-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
            >
              <option value="">Lot reagen</option>
              {daftarLot.map((r) => (
                <option key={r.id} value={r.no_lot}>
                  {r.no_lot} · {r.nama}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={nilai.lot_reagen || ""}
              disabled={disabled}
              onChange={(e) => onChange({ lot_reagen: e.target.value })}
              placeholder="Lot reagen"
              className="h-7 w-full min-w-[70px] rounded border border-input bg-white px-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
            />
          )}
        </div>
      </td>
    </tr>
  );
}