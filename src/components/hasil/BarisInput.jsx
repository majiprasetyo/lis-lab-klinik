import { useState } from "react";
import { formatTanggal } from "@/lib/format";
import {
  deltaPersen,
  deltaSignifikan,
  hitungFlag,
  isKritisFlag,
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
  if (!prev)
    return <span className="text-[11px] text-muted-foreground">—</span>;

  const kualitatif = item.test?.tipe_hasil === "kualitatif";
  const persen = kualitatif ? null : deltaPersen(prev.nilai_angka, angkaBaru);
  const tanda = deltaSignifikan(persen);

  return (
    <div className="space-y-0.5">
      <p className="tnum text-[11px] text-muted-foreground">
        {formatTanggal(prev.waktu_hasil)}
      </p>
      <p className="tnum text-[12px] font-semibold text-foreground">
        {teksHasil(prev)}
      </p>
      {persen !== null ? (
        <p
          className={cn(
            "tnum text-[11px] font-semibold",
            tanda ? "text-red-700" : "text-muted-foreground",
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
  onPindahBaris,
}) {
  const test = item.test;
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const opsi = Array.isArray(test?.opsi_hasil)
    ? test.opsi_hasil.filter(Boolean)
    : [];
  const chips = kualitatif && !opsi.length ? pilihanCepat(test) : [];
  // Satu kontrol untuk hasil kualitatif: pilihan baku; kotak ketik hanya bila memilih "Lainnya".
  const teksSekarang = String(nilai.teks ?? "");
  const diLuarOpsi = teksSekarang.trim() !== "" && !opsi.includes(teksSekarang);
  const [ketikManual, setKetikManual] = useState(false);
  const modeManual = opsi.length > 0 && (ketikManual || diLuarOpsi);

  const kodeTes = test?.kode;
  const opsiReagen = (reagen || []).filter((r) =>
    Array.isArray(r.test_kode) ? r.test_kode.includes(kodeTes) : false,
  );
  const lotTersimpan = String(nilai.lot_reagen || "");
  const daftarLot =
    lotTersimpan && !opsiReagen.some((r) => r.no_lot === lotTersimpan)
      ? [
          ...opsiReagen,
          { id: "__lama", no_lot: lotTersimpan, nama: "lot terakhir" },
        ]
      : opsiReagen;
  const preview = hitungFlag({
    test,
    angka: nilai.angka,
    teks: nilai.teks,
    rujukan: item.rujukan,
    kritis: item.kritis,
  });
  // Pratinjau penanda: kosong → "—"; angka tanpa nilai rujukan → "Tanpa rujukan" (bukan "Normal").
  const kosong = kualitatif
    ? !String(nilai.teks ?? "").trim()
    : nilai.angka === null || nilai.angka === undefined || nilai.angka === "";
  const adaRujukan =
    item.rujukan &&
    ((item.rujukan.nilai_bawah !== null &&
      item.rujukan.nilai_bawah !== undefined) ||
      (item.rujukan.nilai_atas !== null &&
        item.rujukan.nilai_atas !== undefined));
  const flagPratinjau = kosong
    ? null
    : !kualitatif && !adaRujukan && preview.flag === "N"
      ? "Tanpa rujukan"
      : preview.flag;

  const flagTampil =
    item.hasil?.status === "divalidasi" ? item.hasil.flag : flagPratinjau;
  const isKritis = isKritisFlag(flagTampil);
  const isAbnormal = flagTampil === "H" || flagTampil === "L";
  const isDelta =
    !kualitatif &&
    !kosong &&
    item.sebelumnya &&
    deltaSignifikan(deltaPersen(item.sebelumnya.nilai_angka, nilai.angka));

  const kelasBaris =
    error || isKritis
      ? "bg-red-50/75 hover:bg-red-50 shadow-[inset_3px_0_0_0_#dc2626]"
      : isAbnormal || isDelta
        ? "bg-amber-50/60 hover:bg-amber-50/90 shadow-[inset_3px_0_0_0_#d97706]"
        : "hover:bg-slate-50/70";

  const kelasBatasInput =
    error || isKritis
      ? "border-red-400 focus:ring-red-400/40"
      : isAbnormal || isDelta
        ? "border-amber-400 focus:ring-amber-400/40"
        : "border-input focus:ring-primary/40";

  /** Enter / Shift+Enter (dan ↑↓ untuk kotak ketik) langsung pindah antar baris hasil. */
  function tanganiTombolNilai(e, izinkanPanah = true) {
    if (!onPindahBaris || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onPindahBaris(e.currentTarget, e.shiftKey ? -1 : 1);
      return;
    }
    if (izinkanPanah && e.key === "ArrowDown") {
      e.preventDefault();
      onPindahBaris(e.currentTarget, 1);
    } else if (izinkanPanah && e.key === "ArrowUp") {
      e.preventDefault();
      onPindahBaris(e.currentTarget, -1);
    }
  }

  return (
    <tr
      className={cn(
        "border-b border-border align-top transition-colors last:border-0",
        kelasBaris,
      )}
    >
      <td className="px-2.5 py-2">
        <p className="text-[12px] font-semibold text-foreground">
          {item.test_nama}
        </p>
        <p className="tnum text-[11px] text-muted-foreground">
          {item.test_kode}
          {item.bagian ? ` · ${item.bagian}` : ""}
        </p>
        {test?.metode ? (
          <p className="text-[10px] text-muted-foreground">
            Metode: {test.metode}
          </p>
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
                data-hasil-nilai={modeManual ? undefined : "1"}
                value={modeManual ? "__lain" : teksSekarang}
                disabled={disabled}
                onKeyDown={(e) => tanganiTombolNilai(e, false)}
                onChange={(e) => {
                  if (e.target.value === "__lain") {
                    setKetikManual(true);
                    onChange({ teks: "" });
                  } else {
                    setKetikManual(false);
                    onChange({ teks: e.target.value });
                  }
                }}
                aria-label={`Hasil ${item.test_nama}`}
                className={cn(
                  "h-8 w-full min-w-[130px] rounded border bg-white px-1.5 text-[12px] font-semibold focus:outline-none focus:ring-2 disabled:bg-muted",
                  kelasBatasInput,
                )}
              >
                <option value="">Pilih hasil</option>
                {opsi.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
                <option value="__lain">Lainnya (ketik)</option>
              </select>
            ) : null}
            {!opsi.length || modeManual ? (
              <input
                data-hasil-nilai="1"
                value={teksSekarang}
                disabled={disabled}
                autoFocus={ketikManual && !teksSekarang}
                onKeyDown={(e) => tanganiTombolNilai(e, true)}
                onChange={(e) => onChange({ teks: e.target.value })}
                aria-label={`${opsi.length ? "Hasil lain" : "Hasil"} ${item.test_nama}`}
                placeholder={
                  opsi.length ? "Ketik hasil" : "Nilai / pilih cepat"
                }
                className={cn(
                  "h-8 w-full min-w-[130px] rounded border bg-white px-2 text-[12px] font-semibold focus:outline-none focus:ring-2 disabled:bg-muted",
                  kelasBatasInput,
                )}
              />
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <input
              data-hasil-nilai="1"
              type="number"
              step="any"
              inputMode="decimal"
              value={nilai.angka ?? ""}
              disabled={disabled}
              onKeyDown={(e) => tanganiTombolNilai(e, true)}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange({ angka: e.target.value })}
              aria-label={`Hasil ${item.test_nama}${item.test?.satuan ? ` (${item.test.satuan})` : ""}`}
              placeholder="Masukkan angka"
              className={cn(
                "tnum h-8 w-full min-w-[90px] rounded border bg-white px-2 text-[12px] font-semibold focus:outline-none focus:ring-2 disabled:bg-muted",
                kelasBatasInput,
              )}
            />
            <span className="text-[11px] text-muted-foreground">
              {item.test?.satuan || ""}
            </span>
          </div>
        )}

        {kualitatif && chips.length && !disabled ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                tabIndex={-1}
                onClick={() => onChange({ teks: c })}
                className={cn(
                  "rounded border px-1.5 py-0.5 text-[11px] font-semibold",
                  nilai.teks === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white hover:bg-muted",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-1 flex items-center gap-1">
          <FlagBadge flag={flagTampil} />
          {item.hasil ? (
            <span className="text-[10px] text-muted-foreground">tersimpan</span>
          ) : null}
          {!item.hasil &&
          kualitatif &&
          item.test?.nilai_bawaan &&
          nilai.teks === item.test.nilai_bawaan ? (
            <span className="text-[10px] font-semibold text-amber-700">
              nilai bawaan, ubah bila tidak normal
            </span>
          ) : null}
        </div>

        {error ? (
          <p className="mt-1 max-w-[220px] text-[11px] font-semibold text-red-700">
            {error}
          </p>
        ) : null}
      </td>

      <td className="px-2.5 py-2">
        {/* Sumber rujukan cukup sebagai tooltip agar kolom tidak penuh (terutama di HP). */}
        <p
          className={cn(
            "tnum text-[11px] text-foreground",
            item.rujukan?.sumber &&
              "cursor-help underline decoration-dotted underline-offset-2",
          )}
          title={
            item.rujukan?.sumber ? `Sumber: ${item.rujukan.sumber}` : undefined
          }
        >
          {item.rujukanTeks || test?.nilai_normal_teks || "—"}
        </p>
        {!item.rujukanTeks && test?.nilai_normal_teks ? (
          <p className="text-[10px] text-muted-foreground">Nilai normal</p>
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
          aria-label={`Catatan ${item.test_nama}`}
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
              ariaLabel={`Alat untuk ${item.test_nama}`}
              onChange={(v) => onChange({ alat: v })}
            />
          </div>
          {daftarLot.length ? (
            <select
              value={lotTersimpan}
              disabled={disabled}
              onChange={(e) => onChange({ lot_reagen: e.target.value })}
              aria-label={`Lot reagen ${item.test_nama}`}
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
              aria-label={`Lot reagen ${item.test_nama}`}
              placeholder="Lot reagen"
              className="h-7 w-full min-w-[70px] rounded border border-input bg-white px-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
            />
          )}
        </div>
      </td>
    </tr>
  );
}
