import { createFileRoute } from "@tanstack/react-router";
import { LayarMemuat } from "@/components/common/LayarMemuat";
import { KeyRound, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";

export const Route = createFileRoute("/ganti-password")({
  ssr: false,
  pendingComponent: LayarMemuat,
  component: GantiPasswordPage,
  head: () => ({ meta: [{ title: "Ganti password · LIS Labkes Purwakarta" }] }),
});

function GantiPasswordPage() {
  const returnTo = safeReturnTo();
  const [lama, setLama] = useState("");
  const [baru, setBaru] = useState("");
  const [ulang, setUlang] = useState("");
  const [wajib, setWajib] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!base44.auth.hasToken()) {
      window.location.href = `/login?returnTo=${encodeURIComponent(window.location.href)}`;
      return;
    }
    base44.auth.passwordStatus().then((s) => setWajib(!!s?.must_change)).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (baru.length < 8) return setError("Password baru minimal 8 karakter");
    if (baru !== ulang) return setError("Ulangi password baru tidak sama");
    if (baru === lama) return setError("Password baru harus berbeda dari password lama");
    setBusy(true);
    try {
      await base44.auth.changePassword({ current_password: lama, new_password: baru });
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Gagal mengganti password");
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      icon={KeyRound}
      title="Ganti password"
      subtitle={wajib ? "Anda masuk dengan password sementara. Buat password baru untuk melanjutkan." : "LIS Labkes Purwakarta"}
    >
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        {[
          ["pw-lama", wajib ? "Password sementara" : "Password lama", lama, setLama, "current-password"],
          ["pw-baru", "Password baru (minimal 8 karakter)", baru, setBaru, "new-password"],
          ["pw-ulang", "Ulangi password baru", ulang, setUlang, "new-password"],
        ].map(([id, label, value, set, ac]) => (
          <div key={id} className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id={id} type="password" autoComplete={ac} value={value} onChange={(e) => set(e.target.value)} className="h-12 pl-10" required />
            </div>
          </div>
        ))}
        <SubmitButton busy={busy} busyLabel="Menyimpan...">
          Simpan password baru
        </SubmitButton>
      </form>
      {!wajib ? (
        <p className="mt-6 text-center text-sm">
          <a href={returnTo} className="font-medium text-primary hover:underline">Batal</a>
        </p>
      ) : null}
    </AuthLayout>
  );
}
