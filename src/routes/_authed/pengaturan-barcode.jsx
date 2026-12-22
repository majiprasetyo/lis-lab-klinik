import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Eye, Printer, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Select } from "@/components/common/Field";
import { PrintArea } from "@/components/common/PrintArea";
import { Button } from "@/components/ui/button";
import { LabelPrint } from "@/components/order/LabelPrint";
import { bacaPengaturanPrinter, cetakRawTeksQz } from "@/lib/qz-tray";
import { buatLabelZpl } from "@/lib/qz-zpl";
import { useAuth } from "@/lib/AuthContext";
import { canHandleSpecimen } from "@/lib/roles";
import { cn } from "@/lib/utils";
import {
  ISI_BARCODE,
  MODUL_DOT,
  TINGGI_MM,
  ZONA_SEPI_MIN_MM,
  bacaPengaturanBarcode,
  isiBarcode,
  simpanPengaturanBarcode,
  ukuranBarcode,
} from "@/lib/barcode-label";

export const Route = createFileRoute("/_authed/pengaturan-barcode")({
  component: PengaturanBarcodePage,
  head: () => ({
    meta: [{ title: "Pengaturan Barcode Label · LIS Labkes Purwakarta" }],
  }),
});

// Data contoh fiktif. No. lab bertanggal 2099 supaya label uji tidak pernah cocok dengan
// order sungguhan bila terpindai di Sampling/Penerimaan atau dikirim alat.
const ORDER_UJI = {
  no_lab: "LK-991231-9999",
  nama_pasien: "PASIEN UJI BARCODE",
  tgl_lahir: "2000-01-01",
  jenis_kelamin: "L",
  prioritas: "rutin",
};
const SPESIMEN_UJI = [
  {
    id: "uji-1",
    barcode: "LK-991231-9999-DAR",
    jenis_spesimen: "Darah EDTA",
    created_date: "2099-12-31T00:00:00.000Z",
  },
  {
    id: "uji-2",
    barcode: "LK-991231-9999-SIT",
    jenis_spesimen: "Darah sitrat",
    created_date: "2099-12-31T00:00:00.001Z",
  },
  {
    id: "uji-3",
    barcode: "LK-991231-9999-DAR2",
    jenis_spesimen: "Darah EDTA (tabung kedua)",
    created_date: "2099-12-31T00:00:00.002Z",
  },
];

const VARIAN = [
  { isi: "angka", modul: 3 },
  { isi: "angka", modul: 2 },
  { isi: "kode", modul: 2 },
  { isi: "lengkap", modul: 1 },
];

function labelIsi(v) {
  return ISI_BARCODE.find((i) => i.value === v)?.label || v;
}

function Chip({ aktif, disabled, onClick, children, title }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={aktif}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold",
        aktif
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted",
        disabled && "cursor-not-allowed opacity-50 hover:bg-card",
      )}
    >
      {children}
    </button>
  );
}

function Grup({ label, children }) {
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-foreground">{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1.5"
      >
        {children}
      </div>
    </div>
  );
}

function PengaturanBarcodePage() {
  const { user } = useAuth();
  const boleh = canHandleSpecimen(user);
  const [p, setP] = useState(() => bacaPengaturanBarcode());
  const [preview, setPreview] = useState(false);
  const [cetak, setCetak] = useState(null);

  // Ukur dengan isi terpanjang (tabung DAR2) agar status "muat" berlaku untuk semua tabung.
  const ukur = useMemo(() => {
    const hasil = {};
    ISI_BARCODE.forEach(({ value }) => {
      const isi = isiBarcode(SPESIMEN_UJI[2], {
        isi: value,
        semua: SPESIMEN_UJI,
      });
      hasil[value] = {
        isi,
        per: Object.fromEntries(
          MODUL_DOT.map((m) => [m, ukuranBarcode(isi, m)]),
        ),
      };
    });
    return hasil;
  }, []);

  const aktif = ukur[p.isi];
  const ukAktif = aktif.per[p.modul];

  function ubah(patch) {
    setP((lama) => {
      const baru = { ...lama, ...patch };
      // Modul yang tidak muat untuk isi baru diturunkan ke yang muat.
      if (!ukur[baru.isi].per[baru.modul].muat) {
        baru.modul =
          [...MODUL_DOT].reverse().find((m) => ukur[baru.isi].per[m].muat) || 1;
      }
      return baru;
    });
  }

  function simpan() {
    simpanPengaturanBarcode(p);
    toast.success("Pengaturan barcode disimpan untuk komputer ini");
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Pengaturan Barcode Label"
        description="Label spesimen 50 × 25 mm · Zebra ZD230 203 dpi (8 dot/mm). Berlaku untuk komputer ini."
      />

      {!boleh ? (
        <p className="rounded border border-border bg-muted px-3 py-2 text-[12px] text-muted-foreground">
          Peran Anda tidak berwenang mengatur label spesimen.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-3 rounded border border-border bg-card p-3">
            <Field label="Simbologi" className="max-w-[220px]">
              <Select value="code128" onChange={() => {}}>
                <option value="code128">Code 128</option>
              </Select>
            </Field>

            <Grup label="Isi barcode">
              {ISI_BARCODE.map((i) => (
                <Chip
                  key={i.value}
                  aktif={p.isi === i.value}
                  onClick={() => ubah({ isi: i.value })}
                >
                  {i.label}
                </Chip>
              ))}
            </Grup>

            <Grup label="Lebar modul (garis tersempit)">
              {MODUL_DOT.map((m) => {
                const u = aktif.per[m];
                return (
                  <Chip
                    key={m}
                    aktif={p.modul === m}
                    disabled={!u.muat}
                    title={
                      u.muat
                        ? `Lebar barcode ${u.lebarMm.toFixed(1)} mm`
                        : `Tidak muat: barcode ${u.lebarMm.toFixed(1)} mm, zona sepi < ${ZONA_SEPI_MIN_MM} mm`
                    }
                    onClick={() => ubah({ modul: m })}
                  >
                    {m} dot ({(m / 8).toFixed(3).replace(/0$/, "")} mm)
                    <span className="text-[11px] font-normal">
                      {u.muat ? `· ${u.lebarMm.toFixed(1)} mm` : "· tidak muat"}
                    </span>
                  </Chip>
                );
              })}
            </Grup>

            <Grup label="Tinggi barcode">
              {TINGGI_MM.map((t) => (
                <Chip
                  key={t}
                  aktif={p.tinggi === t}
                  onClick={() => ubah({ tinggi: t })}
                >
                  {t} mm
                </Chip>
              ))}
            </Grup>
            {p.tinggi >= 15 ? (
              <p className="text-[11px] text-muted-foreground">
                Pada 15 mm baris tanggal lahir/JK/jenis spesimen tidak dicetak
                agar label tetap 25 mm. Kode tabung tetap terbaca di bawah
                barcode.
              </p>
            ) : null}

            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded border border-border bg-muted/40 p-2 text-[12px]">
              <dt className="text-muted-foreground">Contoh isi</dt>
              <dd className="tnum font-semibold">{aktif.isi}</dd>
              <dt className="text-muted-foreground">Lebar barcode</dt>
              <dd className="tnum">
                {ukAktif.lebarMm.toFixed(2)} mm ({ukAktif.lebarDot} dot,{" "}
                {ukAktif.modulTotal} modul)
              </dd>
              <dt className="text-muted-foreground">Zona sepi kiri/kanan</dt>
              <dd className="tnum">
                {ukAktif.zonaSepiMm.toFixed(1)} mm (minimal 3 mm)
              </dd>
            </dl>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={simpan}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Simpan pengaturan
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setPreview(true)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Preview Barcode
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setCetak({ jenis: "aktif" })}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Cetak Sampel Uji
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setCetak({ jenis: "varian" })}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Cetak semua varian
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cetak Sampel Uji: 3 label (EDTA, sitrat, EDTA kedua) dengan
              pengaturan di atas. Cetak semua varian: 4 label pembanding (angka
              3 dot, angka 2 dot, ringkas 2 dot, ID lengkap 1 dot), jenisnya
              tertulis di baris bawah label.
            </p>
          </section>

          <section className="space-y-3 rounded border border-border bg-card p-3">
            <h2 className="text-[13px] font-semibold">Pratinjau ukuran asli</h2>
            {preview ? (
              <div className="rounded border border-dashed border-border bg-white p-2">
                <LabelPrint
                  order={ORDER_UJI}
                  specimens={SPESIMEN_UJI}
                  semua={SPESIMEN_UJI}
                  pengaturan={p}
                />
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground">
                Tekan Preview Barcode untuk melihat label contoh pada ukuran 50
                × 25 mm.
              </p>
            )}
            <div className="space-y-1 rounded border border-amber-300 bg-amber-50 p-2 text-[12px] text-amber-950">
              <p className="font-semibold">
                Saat dialog cetak terbuka (Chrome/Edge):
              </p>
              <ul className="list-disc space-y-0.5 pl-4">
                <li>Printer: Zebra ZD230, ukuran kertas 50 × 25 mm.</li>
                <li>
                  Margin: Tidak ada (None). Skala: Default / 100%. Header &amp;
                  footer: mati.
                </li>
                <li>
                  Di driver Zebra: resolusi 203 dpi, mode Direct Thermal,
                  dithering grafik &quot;None&quot; agar garis tidak dihaluskan.
                </li>
                <li>
                  Uji dengan Newland NLS-HR11 lalu di Mindray BC-5150 sebelum
                  dipakai rutin.
                </li>
              </ul>
            </div>
          </section>
        </div>
      )}

      <PrintArea
        aktif={!!cetak}
        page="50mm 25mm"
        jenis="label"
        cetakQz={async (printer) => {
          const cfg = bacaPengaturanPrinter();
          if (cfg.modeLabel !== "zpl") return false;
          const zpl =
            cetak?.jenis === "varian"
              ? VARIAN.map((v) =>
                  buatLabelZpl({
                    order: ORDER_UJI,
                    specimens: [SPESIMEN_UJI[0]],
                    semua: SPESIMEN_UJI,
                    pengaturan: { ...v, tinggi: p.tinggi },
                    catatan: `UJI: ${labelIsi(v.isi)} · ${v.modul} dot · ${p.tinggi} mm`,
                  }),
                ).join("\n")
              : buatLabelZpl({
                  order: ORDER_UJI,
                  specimens: SPESIMEN_UJI,
                  semua: SPESIMEN_UJI,
                  pengaturan: p,
                });
          await cetakRawTeksQz(printer, zpl);
          return true;
        }}
        onSelesai={() => setCetak(null)}
      >
        {cetak?.jenis === "varian" ? (
          VARIAN.map((v) => (
            <LabelPrint
              key={`${v.isi}-${v.modul}`}
              order={ORDER_UJI}
              specimens={[SPESIMEN_UJI[0]]}
              semua={SPESIMEN_UJI}
              pengaturan={{ ...v, tinggi: p.tinggi }}
              catatan={`UJI: ${labelIsi(v.isi)} · ${v.modul} dot · ${p.tinggi} mm`}
            />
          ))
        ) : cetak ? (
          <LabelPrint
            order={ORDER_UJI}
            specimens={SPESIMEN_UJI}
            semua={SPESIMEN_UJI}
            pengaturan={p}
          />
        ) : null}
      </PrintArea>
    </div>
  );
}
