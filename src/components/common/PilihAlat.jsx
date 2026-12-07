import { useState } from "react";
import { Keyboard } from "lucide-react";
import { Input, Select } from "@/components/common/Field";

/**
 * Pilihan alat dari inventaris (Instrument aktif).
 * Nilai tetap disimpan sebagai teks; nilai lama yang tidak ada di daftar tetap ditampilkan.
 */
export function PilihAlat({ value, onChange, instruments = [], compact = false, disabled }) {
  const [manual, setManual] = useState(false);

  const nama = [
    ...new Set(
      instruments
        .map((i) => String(i.nama_alat || "").trim())
        .filter(Boolean)
    ),
  ];
  const opsi = value && !nama.includes(value) ? [...nama, value] : nama;

  if (compact) {
    return (
      <select
        value={value || ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-full min-w-[70px] rounded border border-input bg-white px-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
      >
        <option value="">Alat</option>
        {opsi.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    );
  }

  if (manual) {
    return (
      <div className="flex gap-1">
        <Input
          value={value || ""}
          disabled={disabled}
          placeholder="Nama alat (ketik manual)"
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setManual(false)}
          className="shrink-0 rounded border border-input px-2 text-[11px] font-semibold hover:bg-muted"
        >
          Daftar
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-1">
      <Select
        value={value || ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— Pilih alat —</option>
        {opsi.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
      <button
        type="button"
        title="Ketik manual"
        onClick={() => setManual(true)}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-input hover:bg-muted"
      >
        <Keyboard className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}