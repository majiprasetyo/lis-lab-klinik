import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { TopBar } from "@/components/layout/TopBar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

export function AppShell({ children }) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-[#1E293B] lg:flex">
        <SidebarNav user={user} />
      </aside>

      <div className="lg:pl-60">
        <TopBar user={user} onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] px-3 py-4 md:px-6 md:py-5">{children}</main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-64 border-0 bg-[#1E293B] p-0">
          <SheetTitle className="sr-only">Navigasi</SheetTitle>
          <SidebarNav user={user} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}