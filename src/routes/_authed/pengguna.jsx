import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Plus, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { InviteUserDialog } from "@/components/pengguna/InviteUserDialog";
import { PasswordSementaraDialog } from "@/components/pengguna/PasswordSementaraDialog";
import { useAuth } from "@/lib/AuthContext";
import { canManageUsers, labelPeran, LAB_ROLES } from "@/lib/roles";
import { daftarPenggunaFn, resetPasswordPenggunaFn, setPeranFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";

export const Route = createFileRoute("/_authed/pengguna")({
  component: PenggunaPage,
  head: () => ({ meta: [{ title: "Pengguna & Peran · LIS Labkes Purwakarta" }] }),
});

function PenggunaPage() {
  const { user } = useAuth();
  const boleh = canManageUsers(user);
  const daftar = useServerFn(daftarPenggunaFn);
  const setPeran = useServerFn(setPeranFn);
  const resetPw = useServerFn(resetPasswordPenggunaFn);
  const [pwInfo, setPwInfo] = useState(null);

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openInvite, setOpenInvite] = useState(false);
  const [menyimpan, setMenyimpan] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await daftar();
      setUsers(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err?.message || "Gagal memuat daftar pengguna");
    } finally {
      setLoading(false);
    }
  }, [daftar]);

  useEffect(() => {
    if (boleh) muat();
    else setLoading(false);
  }, [boleh, muat]);

  async function resetPassword(u) {
    if (!window.confirm(`Buat password sementara baru untuk ${u.email}? Password lamanya tidak berlaku lagi.`)) return;
    setMenyimpan(u.id);
    try {
      const res = await resetPw({ data: { userId: u.id } });
      setPwInfo({ judul: "Password direset", email: res.email, password: res.password_sementara });
    } catch (err) {
      toast.error(err?.message || "Gagal mereset password");
    } finally {
      setMenyimpan("");
    }
  }

  async function ubahPeran(u, labRole) {
    setMenyimpan(u.id);
    try {
      await setPeran({ data: { userId: u.id, lab_role: labRole } });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, lab_role: labRole } : x)));
      toast.success(`Peran ${u.email} diperbarui`);
    } catch (err) {
      toast.error(err?.message || "Gagal mengubah peran");
    } finally {
      setMenyimpan("");
    }
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Pengguna & Peran" description="Khusus admin laboratorium" />
        <div className="flex items-start gap-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Halaman ini hanya dapat dibuka oleh admin.
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Pengguna & Peran"
        description="Kelola akun LIS, peran laboratorium, dan password pengguna"
        actions={
          <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => setOpenInvite(true)}>
            <Plus className="h-3.5 w-3.5" />
            Tambah pengguna
          </Button>
        }
      />

      {error ? (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded border border-border bg-card">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-semibold">Pengguna</th>
              <th className="px-3 py-2 font-semibold">Akses platform</th>
              <th className="px-3 py-2 font-semibold">Peran laboratorium</th>
              <th className="px-3 py-2 font-semibold">Terdaftar</th>
              <th className="px-3 py-2 font-semibold">Password</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [0, 1, 2].map((i) => (
                <tr key={i}>
                  <td colSpan={5} className="border-t border-border px-3 py-2">
                    <div className="h-6 animate-pulse rounded bg-muted" />
                  </td>
                </tr>
              ))
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={5} className="border-t border-border px-3 py-8 text-center text-muted-foreground">
                  Belum ada pengguna terdaftar.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="border-t border-border px-3 py-2">
                    <p className="font-semibold text-foreground">{u.full_name || "—"}</p>
                    <p className="text-[12px] text-muted-foreground">{u.email}</p>
                  </td>
                  <td className="border-t border-border px-3 py-2">
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] font-semibold">
                      {u.role === "admin" ? "Admin platform" : "Pengguna"}
                    </span>
                  </td>
                  <td className="border-t border-border px-3 py-2">
                    <div className="flex items-center gap-2">
                      <select
                        className="h-8 rounded border border-input bg-white px-1.5 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                        value={u.lab_role || ""}
                        disabled={menyimpan === u.id}
                        onChange={(e) => ubahPeran(u, e.target.value)}
                      >
                        <option value="">— Belum ditetapkan —</option>
                        {LAB_ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-muted-foreground">
                        {u.lab_role ? labelPeran(u.lab_role) : ""}
                      </span>
                    </div>
                  </td>
                  <td className="tnum border-t border-border px-3 py-2 text-[12px] text-muted-foreground">
                    {formatTanggal(u.created_date)}
                  </td>
                  <td className="border-t border-border px-3 py-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 text-[11px]"
                      disabled={menyimpan === u.id}
                      onClick={() => resetPassword(u)}
                    >
                      <KeyRound className="h-3 w-3" />
                      Reset
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Peran menentukan menu dan hak ubah data. Admin dapat mengelola pengguna, master, dan log
        audit; mutu dapat mengelola master dan melihat log audit.
      </p>

      <InviteUserDialog open={openInvite} onOpenChange={setOpenInvite} onInvited={muat} onPassword={setPwInfo} />
      <PasswordSementaraDialog info={pwInfo} onClose={() => setPwInfo(null)} />
    </div>
  );
}