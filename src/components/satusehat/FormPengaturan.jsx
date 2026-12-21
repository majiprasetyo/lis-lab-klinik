import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, Check, Loader2, MapPin, RotateCcw, Save, ShieldAlert, X } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { Field, Input, Select } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DialogCariLocation } from "@/components/satusehat/DialogCariLocation";
import { DialogDaftarkanLocation } from "@/components/satusehat/DialogDaftarkanLocation";
import { simpanSatusehatFn } from "@/lib/server-fns";
import { BAWAAN_SATUSEHAT } from "@/lib/satusehat";

function Chip({ ok, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      {label}
    </span>
  );
}

/** Pengaturan lingkungan, URL, dan saklar izin kirim ke Production. */
export function FormPengaturan({ pengaturan, kredensial, onSaved }) {
  const simpan = useServerFn(simpanSatusehatFn);
  const [lingkungan, setLingkungan] = useState("sandbox");
  const [authUrl, setAuthUrl] = useState("");
  const [fhirUrl, setFhirUrl] = useState("");
  const [locationId, setLocationId] = useState("");
  const [locationNama, setLocationNama] = useState("");
  const [izin, setIzin] = useState(false);
  const [autoValidasi, setAutoValidasi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [cariLocation, setCariLocation] = useState(false);
  const [daftarkanLocation, setDaftarkanLocation] = useState(false);

  useEffect(() => {
    if (!pengaturan) return;
    setLingkungan(pengaturan.lingkungan);
    setAuthUrl(pengaturan.auth_url);
    setFhirUrl(pengaturan.fhir_url);
    setLocationId(pengaturan.location_id || "");
    setLocationNama(pengaturan.location_nama || "");
    setIzin(pengaturan.izin_production);
    setAutoValidasi(pengaturan.auto_validasi === true);
  }, [pengaturan]);

  function gantiLingkungan(v) {
    setLingkungan(v);
    setAuthUrl(BAWAAN_SATUSEHAT[v].auth_url);
    setFhirUrl(BAWAAN_SATUSEHAT[v].fhir_url);
    if (v === "production" && !izin) setAutoValidasi(false);
  }

  function isiBawaan() {
    setAuthUrl(BAWAAN_SATUSEHAT[lingkungan].auth_url);
    setFhirUrl(BAWAAN_SATUSEHAT[lingkungan].fhir_url);
  }

  async function kirim() {
    setSaving(true);
    try {
      await simpan({
        data: {
          lingkungan,
          auth_url: authUrl,
          fhir_url: fhirUrl,
          location_id: locationId,
          location_nama: locationNama,
          izin_production: izin,
          auto_validasi: autoValidasi,
        },
      });
      toast.success("Pengaturan SATUSEHAT disimpan");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pengaturan SATUSEHAT");
    } finally {
      setSaving(false);
    }
  }

  const kred = kredensial?.[lingkungan] || {};

  return (
    <Panel
      title="Lingkungan & URL"
      description="Bawaan Sandbox. Kredensial dibaca di server dari Secrets, tidak pernah ditampilkan di sini."
      actions={
        <Button size="sm" className="h-8 gap-1.5 text-[12px]" disabled={saving} onClick={kirim}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Simpan
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Lingkungan" required>
            <Select value={lingkungan} onChange={(e) => gantiLingkungan(e.target.value)}>
              <option value="sandbox">Sandbox</option>
              <option value="production">Production</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-[12px]"
              onClick={isiBawaan}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Isi URL bawaan
            </Button>
          </div>
        </div>

        <Field label="URL auth (OAuth2)" required>
          <Input value={authUrl} maxLength={200} onChange={(e) => setAuthUrl(e.target.value)} />
        </Field>
        <Field label="URL FHIR R4" required>
          <Input value={fhirUrl} maxLength={200} onChange={(e) => setFhirUrl(e.target.value)} />
        </Field>
        <div>
          <div className="flex flex-wrap items-end gap-1.5">
            <label className="block min-w-[180px] flex-1">
              <span className="mb-1 block text-[12px] font-semibold text-foreground">
                Location ID SATUSEHAT
              </span>
              <Input
                value={locationId}
                maxLength={120}
                onChange={(e) => setLocationId(e.target.value)}
                placeholder="Contoh: 7c3a1e2f-…"
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5 text-[12px]"
              onClick={() => setCariLocation(true)}
            >
              <MapPin className="h-3.5 w-3.5" />
              Cari Location
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5 text-[12px]"
              onClick={() => setDaftarkanLocation(true)}
            >
              <Building2 className="h-3.5 w-3.5" />
              Daftarkan Location
            </Button>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Dipakai Encounter sebagai Location/&#123;ID&#125;. Wajib diisi untuk pengiriman ke
            Production. Pendaftaran Location baru khusus admin dan menyimpan ID hasilnya.
          </p>
        </div>

        <div className="rounded border border-border bg-muted/40 px-2.5 py-2">
          <p className="text-[11px] font-semibold text-foreground">
            Kredensial {lingkungan === "production" ? "Production" : "Sandbox"}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Chip ok={!!kred.client_id} label="Client ID" />
            <Chip ok={!!kred.client_secret} label="Client secret" />
            <Chip ok={!!kred.org_id} label="ID organisasi" />
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Kredensial Sandbox memakai SATUSEHAT_STG_CLIENT_ID, SATUSEHAT_STG_CLIENT_SECRET, dan
            SATUSEHAT_STG_ORG_ID di file .env server (lalu restart aplikasi).
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded border border-border px-2.5 py-2">
          <Switch
            checked={izin}
            onCheckedChange={(v) => {
              if (v) setKonfirmasi(true);
              else {
                setIzin(false);
                if (lingkungan === "production") setAutoValidasi(false);
              }
            }}
          />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-foreground">
              Izinkan kirim data pasien ke Production
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Bawaan mati. Bila mati, pengiriman dan pencarian ID IHS di Production diblokir di server.
              {izin ? " Status: MENYALA." : " Status: MATI."}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded border border-border bg-muted/30 px-2.5 py-2">
          <Switch
            checked={autoValidasi}
            disabled={lingkungan === "production" && !izin}
            onCheckedChange={(v) => setAutoValidasi(Boolean(v))}
          />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-foreground">
              Kirim otomatis ke SATUSEHAT saat hasil selesai divalidasi
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Bawaan mati. Bila aktif, order yang seluruh syarat FHIR-nya lengkap (ID IHS
              pasien/nakes, kode LOINC, Location) otomatis dikirim di latar belakang saat selesai
              divalidasi. Order yang kurang syarat atau gagal dilewati dan tetap dapat dikirim
              manual dari detail order.
            </p>
          </div>
        </div>
      </div>

      <DialogCariLocation
        open={cariLocation}
        onOpenChange={setCariLocation}
        onPilih={(id, nama) => {
          setLocationId(id);
          setLocationNama(nama || "");
        }}
      />

      <DialogDaftarkanLocation
        open={daftarkanLocation}
        onOpenChange={setDaftarkanLocation}
        onBerhasil={(id, nama) => {
          setLocationId(id);
          setLocationNama(nama || "");
          onSaved?.();
        }}
      />

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              Aktifkan izin Production?
            </DialogTitle>
            <DialogDescription className="text-[12px]">
              Setelah menyala, data pasien dapat dikirim ke lingkungan Production SATUSEHAT. Pastikan
              kredensial, NIK, dan ID IHS sudah benar. Tekan Simpan setelah konfirmasi untuk
              menyimpan pengaturan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setKonfirmasi(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                setIzin(true);
                setKonfirmasi(false);
              }}
            >
              Ya, aktifkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pengaturan?.izin_production ? (
        <div className="mt-2">
          <StatusBadge tone="red">Izin Production tersimpan: menyala</StatusBadge>
        </div>
      ) : null}
    </Panel>
  );
}