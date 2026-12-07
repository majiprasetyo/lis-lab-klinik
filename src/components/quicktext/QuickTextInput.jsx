import { useId, useState } from "react";
import { Input } from "@/components/common/Field";
import ChipBaris from "@/components/quicktext/ChipBaris";
import { useQuickText } from "@/lib/quicktext-store";
import { terapkanChip } from "@/lib/quicktext";

/**
 * Isian teks satu baris + chip teks cepat untuk kunci field tertentu.
 * Tanpa chip aktif tampil seperti input biasa. `saran` = riwayat autocomplete opsional.
 */
export default function QuickTextInput({
  kunci,
  value,
  onChange,
  saran = [],
  ringkas = false,
  inputClassName,
  className,
  ...props
}) {
  const { chips, mode } = useQuickText(kunci);
  const [fokus, setFokus] = useState(false);
  const daftarId = `qt-${useId()}`;
  const tampilChip = ringkas ? fokus : true;

  return (
    <div className={className}>
      <Input
        list={saran.length ? daftarId : undefined}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFokus(true)}
        onBlur={() => setFokus(false)}
        className={inputClassName}
        {...props}
      />
      {saran.length ? (
        <datalist id={daftarId}>
          {saran.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
      {tampilChip ? (
        <ChipBaris
          chips={chips}
          value={value}
          onPick={(teks) => onChange(terapkanChip(value, teks, mode, false))}
        />
      ) : null}
    </div>
  );
}