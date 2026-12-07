import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Menampilkan password sementara sekali saja, untuk diserahkan admin ke pengguna. */
export function PasswordSementaraDialog({ info, onClose }) {
  const teks = info ? `Akun LIS Labkes PWK\nAlamat: ${window.location.origin}/login\nEmail: ${info.email}\nPassword sementara: ${info.password}` : "";

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      toast.success("Disalin");
    } catch {
      toast.error("Gagal menyalin, salin manual");
    }
  }

  return (
    <Dialog open={!!info} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <KeyRound className="h-4 w-4" />
            {info?.judul || "Password sementara"}
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            Serahkan ke pengguna secara langsung atau lewat pesan pribadi. Password ini hanya ditampilkan
            sekarang dan wajib diganti saat login pertama.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 rounded border border-border bg-muted/50 p-3 text-[13px]">
          <p>
            <span className="text-muted-foreground">Email:</span> <span className="font-semibold">{info?.email}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Password sementara:</span>{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-[15px] font-bold tracking-wider">{info?.password}</code>
          </p>
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={salin}>
            <Copy className="h-3.5 w-3.5" />
            Salin
          </Button>
          <Button size="sm" onClick={onClose}>
            Selesai
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
