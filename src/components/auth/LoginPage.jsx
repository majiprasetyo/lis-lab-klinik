import { Lock, LogIn, Mail } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, AuthLink, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginWithMfa } from "@/lib/authMfa";
import { safeReturnTo } from "@/lib/authReturnTo";

// Halaman /login. ?returnTo= adalah halaman tujuan setelah berhasil masuk.
export function LoginPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await loginWithMfa(email, password);
      // Password sementara (akun baru / direset admin) wajib diganti dulu.
      window.location.href = result.must_change_password
        ? `/ganti-password?returnTo=${encodeURIComponent(returnTo)}`
        : returnTo;
    } catch (err) {
      setError(err.message || "Email atau password salah");
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={LogIn} title="LIS Labkes Purwakarta" subtitle="Masuk ke Sistem Informasi Laboratorium">
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login-email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-email" type="email" autoComplete="email" autoFocus placeholder="nama@contoh.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="login-password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="Memproses...">
          Masuk
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        <AuthLink to="/forgot-password" returnTo={returnTo}>
          Lupa password?
        </AuthLink>
        <span className="mx-1.5">·</span>
        Belum punya akun? Hubungi admin laboratorium.
      </p>
    </AuthLayout>
  );
}
