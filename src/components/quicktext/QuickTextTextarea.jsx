import { Textarea } from "@/components/common/Field";
import ChipBaris from "@/components/quicktext/ChipBaris";
import { useQuickText } from "@/lib/quicktext-store";
import { terapkanChip } from "@/lib/quicktext";

/** Isian teks multi-baris + chip teks cepat (mode "tambah" dipisah baris baru). */
export default function QuickTextTextarea({ kunci, value, onChange, className, ...props }) {
  const { chips, mode } = useQuickText(kunci);

  return (
    <div className={className}>
      <Textarea value={value || ""} onChange={(e) => onChange(e.target.value)} {...props} />
      <ChipBaris
        chips={chips}
        value={value}
        multiline
        onPick={(teks) => onChange(terapkanChip(value, teks, mode, true))}
      />
    </div>
  );
}