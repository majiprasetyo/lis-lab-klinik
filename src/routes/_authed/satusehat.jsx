import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { FormPengaturan } from "@/components/satusehat/FormPengaturan";
import { PanelKoneksi } from "@/components/satusehat/PanelKoneksi";
import { RingkasanPengiriman } from "@/components/satusehat/RingkasanPengiriman";
import { useAuth } from "@/lib/AuthContext";
import { canManageSatusehat } from "@/lib/roles";
import { muatSatusehatFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/satusehat")({
  component: SatusehatPage,
  head: () => ({ meta: [{ title: "Integrasi SATUSEHAT · LIS Labkes Purwakarta" }] }),
});

function SatusehatPage() {
  const { user, isLoadingAuth } = useAuth();
  const muat = useServerFn(muatSatusehatFn);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const boleh = canManageSatusehat(user);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await muat());
    } catch (err) {
      toast.error(err?.message || "Gagal memuat pengaturan SATUSEHAT");
    } finally {
      setLoading(false);
    }
  }, [muat]);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!boleh) {
      setLoading(false);
      return;
    }
    reload();
  }, [isLoadingAuth, boleh, reload]);

  if (isLoadingAuth) {
    return <p className="text-[13px] text-muted-foreground">Memuat…</p>;
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Integrasi SATUSEHAT" />
        <Panel title="Akses terbatas">
          <div className="flex items-start gap-2 text-[12px] text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Halaman ini hanya dapat dibuka oleh peran admin. Hubungi admin laboratorium bila
              pengaturan integrasi perlu diubah.
            </p>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Integrasi SATUSEHAT"
        description="Pengaturan pengiriman manual per order & opsi kirim otomatis setelah validasi — hanya admin"
      />

      {loading && !data ? (
        <p className="text-[13px] text-muted-foreground">Memuat pengaturan…</p>
      ) : data ? (
        <div className="space-y-3">
          <RingkasanPengiriman ringkasan={data.ringkasan} />
          <FormPengaturan
            pengaturan={data.pengaturan}
            kredensial={data.kredensial}
            onSaved={reload}
          />
          <PanelKoneksi pengaturan={data.pengaturan} />
          <Panel title="Aturan pengiriman">
            <ul className="space-y-1 text-[12px] leading-snug text-muted-foreground">
              <li>
                Kredensial hanya dibaca di server dari Secrets: tidak dikirim ke browser, tidak
                ditulis ke log, dan tidak disimpan di entity.
              </li>
              <li>
                Bawaan pengiriman bersifat manual per order dari detail order. Admin dapat
                mengaktifkan saklar kirim otomatis setelah validasi bila syarat FHIR sudah siap.
              </li>
              <li>
                Urutan resource: Encounter → ServiceRequest → Specimen → Observation →
                DiagnosticReport, memakai identifier sys-ids agar idempoten.
              </li>
              <li>
                Saklar izin Production hanya mengunci POST/PUT. Pencarian ID IHS (baca) tetap boleh
                di Production.
              </li>
              <li>
                Setiap permintaan tercatat pada{" "}
                <Link to="/satusehat-log" className="font-semibold text-primary hover:underline">
                  Log SATUSEHAT
                </Link>{" "}
                tanpa isi data pasien.
              </li>
            </ul>
          </Panel>
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">Pengaturan belum dapat dimuat.</p>
      )}
    </div>
  );
}