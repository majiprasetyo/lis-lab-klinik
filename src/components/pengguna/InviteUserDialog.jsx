import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import { LAB_ROLES } from "@/lib/roles";
import { undangPenggunaFn } from "@/lib/server-fns";

export function InviteUserDialog({ open, onOpenChange, onInvited, onPassword }) {
  const undang = useServerFn(undangPenggunaFn);
  const [email, setEmail] = useState("");
  const [nama, setNama] = useState("");
  const [labRole, setLabRole] = useState("analis");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setEmail("");
      setNama("");
      setLabRole("analis");
    }
  }, [open]);

  async function kirim() {
    if (!email.trim()) {
      toast.error("Email wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const res = await undang({ data: { email: email.trim(), lab_role: labRole, full_name: nama.trim() || undefined } });
      toast.success("Akun dibuat");
      onInvited?.();
      onPassword?.({ judul: "Akun baru dibuat", email: res.email, password: res.password_sementara });
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal membuat akun");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Tambah pengguna baru</DialogTitle>
          <DialogDescription className="text-[12px]">
            Akun langsung dibuat dengan password sementara yang Anda serahkan ke pengguna.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Email" required>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@labkes.purwakartakab.go.id"
            />
          </Field>
          <Field label="Nama lengkap">
            <Input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama sesuai SK" />
          </Field>
          <Field label="Peran laboratorium" required>
            <Select value={labRole} onChange={(e) => setLabRole(e.target.value)}>
              {LAB_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Buat akun
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}