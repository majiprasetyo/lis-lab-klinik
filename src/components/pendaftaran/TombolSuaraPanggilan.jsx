import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Nyalakan/matikan suara panggilan antrean di komputer ini. */
export function TombolSuaraPanggilan({ aktif, onUbah, className }) {
  const Ikon = aktif ? Volume2 : VolumeX;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-pressed={aktif}
      onClick={onUbah}
      title="Suara panggilan dari komputer ini, di samping suara layar TV. Pilihan tersimpan di komputer ini."
      className={cn("gap-1 bg-white", aktif && "border-primary text-primary", className)}
    >
      <Ikon className="h-3.5 w-3.5" />
      {aktif ? "Suara nyala" : "Suara mati"}
    </Button>
  );
}
