import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, num } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KonfirmasiDaftarkan } from "@/components/satusehat/KonfirmasiDaftarkan";
import { bentukLocation, isianLocationBawaan } from "@/lib/location-fhir";
import { daftarkanLocationFn, infoLocationFn } from "@/lib/server-fns";

/** Form pendaftaran Location laboratorium — seluruh isian dapat diubah. */
export function DialogDaftarkanLocation({ open, onOpenChange, onBerhasil }) {
  const info = useServerFn(infoLocationFn);
  const daftar = useServerFn(daftarkanLocationFn);
  const [infoData, setInfoData] = useState(null);
  const [isian, setIsian] = useState(() => isianLocationBawaan(""));
  const [memuat, setMemuat] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [pesan, setPesan] = useState("");
  const [konfirmasi, setKonfirmasi] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPesan("");
    setMemuat(true);
    info()
      .then((d) => {
        setInfoData(d);
        setIsian(isianLocationBawaan(d.org_id));
      })
      .catch((err) => setPesan(err?.message || "Gagal memuat informasi lingkungan"))
      .finally(() => setMemuat(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const resource = useMemo(
    () => bentukLocation(isian, infoData?.org_id || ""),
    [isian, infoData]
  );

  function set(k, v) {
    setIsian((s) => ({ ...s, [k]: v }));
  }

  async function kirim(kata) {
    setMengirim(true);
    setPesan("");
    try {
      const hasil = await daftar({
        data: {
          konfirmasi: kata,
          isian: {
            ...isian,
            longitude: num(isian.longitude),
            latitude: num(isian.latitude),
            altitude: num(isian.altitude),
          },
        },
      });
      setKonfirmasi(false);
      if (hasil?.sudah_ada) {
        setPesan(hasil.pesan);
        return;
      }
      toast.success(`Location terdaftar dan disimpan: ${hasil.id}`);
      onBerhasil?.(hasil.id, hasil.nama || isian.name);
      onOpenChange(false);
    } catch (err) {
      setKonfirmasi(false);
      setPesan(err?.message || "Gagal mendaftarkan Location");
    } finally {
      setMengirim(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <Building2 className="h-4 w-4 text-primary" />
              Daftarkan Location SATUSEHAT
            </DialogTitle>
            <DialogDescription className="text-[12px]">
              Satu kali POST /Location ke lingkungan {infoData?.lingkungan_label || "aktif"}. Server
              lebih dulu mencari Location organisasi; bila identifier sudah terdaftar, pendaftaran
              dibatalkan. Tidak ada data pasien yang dikirim.
            </DialogDescription>
          </DialogHeader>

          {memuat ? (
            <div className="flex items-center gap-2 py-6 text-[12px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat formulir…
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Nama Location" required className="sm:col-span-2">
                  <Input value={isian.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
                </Field>
                <Field label="Deskripsi" className="sm:col-span-2">
                  <Input
                    value={isian.description}
                    maxLength={500}
                    onChange={(e) => set("description", e.target.value)}
                  />
                </Field>
                <Field label="Status" required>
                  <Select value={isian.status} onChange={(e) => set("status", e.target.value)}>
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                    <option value="suspended">suspended</option>
                  </Select>
                </Field>
                <Field label="Mode" required>
                  <Select value={isian.mode} onChange={(e) => set("mode", e.target.value)}>
                    <option value="instance">instance</option>
                    <option value="kind">kind</option>
                  </Select>
                </Field>
                <Field label="Identifier — system" hint="Bawaan: sys-ids.kemkes.go.id/location/{ORG_ID}">
                  <Input
                    value={isian.identifier_system}
                    maxLength={300}
                    onChange={(e) => set("identifier_system", e.target.value)}
                  />
                </Field>
                <Field label="Identifier — value" required>
                  <Input
                    value={isian.identifier_value}
                    maxLength={120}
                    onChange={(e) => set("identifier_value", e.target.value)}
                  />
                </Field>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <Field label="Physical type — system">
                  <Input
                    value={isian.physical_type_system}
                    maxLength={200}
                    onChange={(e) => set("physical_type_system", e.target.value)}
                  />
                </Field>
                <Field label="Code">
                  <Input
                    value={isian.physical_type_code}
                    maxLength={40}
                    onChange={(e) => set("physical_type_code", e.target.value)}
                  />
                </Field>
                <Field label="Display">
                  <Input
                    value={isian.physical_type_display}
                    maxLength={120}
                    onChange={(e) => set("physical_type_display", e.target.value)}
                  />
                </Field>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-4">
                <Field label="Alamat — use">
                  <Select value={isian.address_use} onChange={(e) => set("address_use", e.target.value)}>
                    <option value="work">work</option>
                    <option value="home">home</option>
                    <option value="temp">temp</option>
                    <option value="old">old</option>
                    <option value="billing">billing</option>
                  </Select>
                </Field>
                <Field label="Alamat — line" className="sm:col-span-3">
                  <Input
                    value={isian.address_line}
                    maxLength={300}
                    onChange={(e) => set("address_line", e.target.value)}
                  />
                </Field>
                <Field label="Kota">
                  <Input
                    value={isian.address_city}
                    maxLength={120}
                    onChange={(e) => set("address_city", e.target.value)}
                  />
                </Field>
                <Field label="Kode pos">
                  <Input
                    value={isian.address_postal}
                    maxLength={20}
                    onChange={(e) => set("address_postal", e.target.value)}
                  />
                </Field>
                <Field label="Negara">
                  <Input
                    value={isian.address_country}
                    maxLength={10}
                    onChange={(e) => set("address_country", e.target.value)}
                  />
                </Field>
              </div>

              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  administrativeCode
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <Field label="Provinsi">
                    <Input value={isian.adm_province} maxLength={20} onChange={(e) => set("adm_province", e.target.value)} />
                  </Field>
                  <Field label="Kota / kabupaten">
                    <Input value={isian.adm_city} maxLength={20} onChange={(e) => set("adm_city", e.target.value)} />
                  </Field>
                  <Field label="Kecamatan">
                    <Input value={isian.adm_district} maxLength={20} onChange={(e) => set("adm_district", e.target.value)} />
                  </Field>
                  <Field label="Kelurahan / desa">
                    <Input value={isian.adm_village} maxLength={20} onChange={(e) => set("adm_village", e.target.value)} />
                  </Field>
                  <Field label="RT (opsional)">
                    <Input value={isian.adm_rt} maxLength={10} onChange={(e) => set("adm_rt", e.target.value)} />
                  </Field>
                  <Field label="RW (opsional)">
                    <Input value={isian.adm_rw} maxLength={10} onChange={(e) => set("adm_rw", e.target.value)} />
                  </Field>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <Field label="Longitude">
                  <Input value={isian.longitude} onChange={(e) => set("longitude", e.target.value)} />
                </Field>
                <Field label="Latitude">
                  <Input value={isian.latitude} onChange={(e) => set("latitude", e.target.value)} />
                </Field>
                <Field label="Altitude">
                  <Input value={isian.altitude} onChange={(e) => set("altitude", e.target.value)} />
                </Field>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded border border-border bg-muted/40 px-2.5 py-2">
                <span className="text-[11px] font-semibold text-foreground">Managing organization</span>
                <StatusBadge tone={infoData?.org_id ? "blue" : "red"}>
                  Organization/{infoData?.org_id || "belum tersedia"}
                </StatusBadge>
                <span className="text-[11px] text-muted-foreground">
                  ID organisasi dibaca di server dari Secrets {infoData?.lingkungan_label || ""}.
                </span>
              </div>

              {pesan ? (
                <p className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-700">
                  {pesan}
                </p>
              ) : null}

              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pratinjau JSON Location
                </p>
                <pre className="max-h-64 overflow-auto rounded border border-border bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-slate-100">
                  {JSON.stringify(resource, null, 2)}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={mengirim}>
              Tutup
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={memuat || mengirim || !infoData?.org_id}
              onClick={() => setKonfirmasi(true)}
            >
              <Send className="h-3.5 w-3.5" />
              Daftarkan ke SATUSEHAT
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <KonfirmasiDaftarkan
        open={konfirmasi}
        onOpenChange={setKonfirmasi}
        onKonfirmasi={kirim}
        mengirim={mengirim}
        lingkunganLabel={infoData?.lingkungan_label}
      />
    </>
  );
}