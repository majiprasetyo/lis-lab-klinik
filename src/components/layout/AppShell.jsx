import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { TopBar } from "@/components/layout/TopBar";
import { CariCepatDialog } from "@/components/layout/CariCepatDialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { AntreanHarianProvider } from "@/hooks/useAntreanHarian";
import { cn } from "@/lib/utils";
import { canAksesWorklist, canKasir } from "@/lib/roles";
import { AlarmKritis } from "@/components/hasil/AlarmKritis";
import { PemberitahuanQris } from "@/components/kasir/PemberitahuanQris";

const kunciCiut = (email) => `lis.sidebar.ciut.${email || "anon"}`;

export function AppShell({ children }) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cariOpen, setCariOpen] = useState(false);
  // Sidebar diciutkan jadi ikon saja; pilihan diingat per pengguna di peramban ini.
  const [ciut, setCiut] = useState(false);

  useEffect(() => {
    try {
      setCiut(localStorage.getItem(kunciCiut(user?.email)) === "1");
    } catch {
      /* localStorage tidak tersedia */
    }
  }, [user?.email]);

  function gantiCiut() {
    const baru = !ciut;
    setCiut(baru);
    try {
      localStorage.setItem(kunciCiut(user?.email), baru ? "1" : "0");
    } catch {
      /* abaikan */
    }
  }

  return (
    <AntreanHarianProvider>
      <div className="min-h-screen bg-background">
        <a
          href="#isi"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        >
          Lewati ke isi halaman
        </a>
        <PemberitahuanQris aktif={canKasir(user)} />
        <CariCepatDialog
          user={user}
          open={cariOpen}
          onOpenChange={setCariOpen}
        />
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-150 lg:flex",
            ciut ? "w-16" : "w-64",
          )}
        >
          <SidebarNav user={user} ciut={ciut} onCiut={gantiCiut} />
        </aside>

        <div
          className={cn(
            "transition-[padding] duration-150",
            ciut ? "lg:pl-16" : "lg:pl-64",
          )}
        >
          <TopBar
            user={user}
            onOpenMenu={() => setMenuOpen(true)}
            onOpenCari={() => setCariOpen(true)}
          />
          <AlarmKritis aktif={canAksesWorklist(user)} />
          <main
            id="isi"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1440px] px-3 py-4 outline-none md:px-6 md:py-5"
          >
            {children}
          </main>
        </div>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-64 border-0 bg-white p-0">
            <SheetTitle className="sr-only">Navigasi</SheetTitle>
            <SidebarNav user={user} onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </AntreanHarianProvider>
  );
}
