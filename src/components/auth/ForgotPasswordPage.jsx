import { KeyRound } from "lucide-react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthLink } from "@/components/auth/parts";
import { safeReturnTo } from "@/lib/authReturnTo";

// Server sendiri tidak mengirim email: password direset oleh admin di menu Pengguna & Peran.
export function ForgotPasswordPage() {
  const returnTo = safeReturnTo();
  return (
    <AuthLayout icon={KeyRound} title="Lupa password" subtitle="Reset dilakukan oleh admin laboratorium">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Hubungi admin LIS. Admin akan membuat password sementara untuk Anda lewat menu
        <span className="font-semibold text-foreground"> Pengguna &amp; Peran → Reset</span>. Setelah login dengan password
        sementara, Anda akan diminta membuat password baru.
      </p>
      <p className="mt-6 text-center text-sm">
        <AuthLink to="/login" returnTo={returnTo}>
          Kembali ke halaman masuk
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
