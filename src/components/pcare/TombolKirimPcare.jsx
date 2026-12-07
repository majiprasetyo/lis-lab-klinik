import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogKirimPcare } from "@/components/pcare/DialogKirimPcare";

/** Tombol "Kirim ke PCare" untuk order penjamin BPJS. */
export function TombolKirimPcare({ order, onSelesai, label = "Kirim ke PCare" }) {
  const [open, setOpen] = useState(false);
  if (!order || order.penjamin !== "bpjs") return null;

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 gap-1 px-2 text-[11px]"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <Send className="h-3 w-3" />
        {label}
      </Button>
      <DialogKirimPcare
        orderId={order.id}
        open={open}
        onOpenChange={setOpen}
        onSelesai={onSelesai}
      />
    </>
  );
}