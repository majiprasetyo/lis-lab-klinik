import { UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { AuthLayout } from "./AuthLayout";

// Signed in to Base44, but not a user of this app (invite-only apps).
export function UserNotRegistered() {
  const { logout } = useAuth();
  return (
    <AuthLayout
      icon={UserX}
      title="Akses belum diberikan"
      subtitle="Akun Anda belum terdaftar pada aplikasi ini."
    >
      <p className="mb-6 text-center text-sm text-foreground">
        Hubungi admin laboratorium untuk mendapatkan undangan, atau masuk menggunakan akun lain.
      </p>
      <Button variant="outline" className="h-12 w-full font-medium" onClick={logout}>
        Keluar
      </Button>
    </AuthLayout>
  );
}
