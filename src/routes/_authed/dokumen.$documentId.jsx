import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, BookOpenCheck, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { BukaBerkas } from "@/components/staff/BerkasField";
import { akuiDokumenFn, daftarBacaDokumenFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { JENIS_DOKUMEN, STATUS_DOKUMEN, TONE_DOKUMEN, labelDari } from "@/lib/mutu";
import { formatTanggal, formatTanggalWaktu, sisaHari } from "@/lib/format";

export const Route = createFileRoute("/_authed/dokumen/$documentId")({
  component: DokumenDetailPage,
  head: () => ({ meta: [{ title: "Dokumen Mutu · LIS Labkes Purwakarta" }] }),
});

function Baris({ label, nilai }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="text-[12px] text-foreground">{nilai}</div>
    </div>
  );
}

function DokumenDetailPage() {
  const { documentId } = Route.useParams();
  const { user } = useAuth();
  const bolehKelola = canManageMaster(user);
  const akui = useServerFn(akuiDokumenFn);
  const muatBaca = useServerFn(daftarBacaDokumenFn);

  const [dok, setDok] = useState(null);
  const [baca, setBaca] = useState(null);
  const [sudahLokal, setSudahLokal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await daftarAktif("ControlledDocument", { id: documentId }, { limit: 1 });
      setDok(rows[0] || null);
      if (bolehKelola) {
        try {
          setBaca(await muatBaca({ data: { document_id: documentId } }));
        } catch {
          setBaca(null);
        }
      }
    } catch (err) {
      toast.error(err?.message || "Gagal memuat dokumen");
    } finally {
      setLoading(false);
    }
  }, [documentId, bolehKelola, muatBaca]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function tandaiDibaca() {
    setSaving(true);
    try {
      await akui({ data: { document_id: documentId } });
      setSudahLokal(true);
      toast.success("Terima kasih — bukti baca tersimpan");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan bukti baca");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-6 text-center text-[12px] text-muted-foreground">Memuat dokumen…</p>;
  }

  if (!dok) {
    return (
      <div className="space-y-3">
        <PageHeader title="Dokumen tidak ditemukan" />
        <Link to="/dokumen" className="text-[12px] font-semibold text-primary hover:underline">
          Kembali ke daftar dokumen
        </Link>
      </div>
    );
  }

  const sudahBaca =
    sudahLokal ||
    (baca?.sudah || []).some(
      (s) => String(s.email).toLowerCase() === String(user?.email || "").toLowerCase()
    );
  const sisa = sisaHari(dok.tanggal_review_berikut);

  return (
    <div className="space-y-4">
      <Link
        to="/dokumen"
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Daftar dokumen
      </Link>

      <PageHeader
        title={dok.judul}
        description={`${dok.nomor_dokumen} · revisi ${dok.revisi_ke || "00"} · ${labelDari(
          JENIS_DOKUMEN,
          dok.jenis
        )}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={TONE_DOKUMEN[dok.status] || "gray"}>
              {labelDari(STATUS_DOKUMEN, dok.status)}
            </StatusBadge>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={saving || sudahBaca || dok.status !== "berlaku"}
              onClick={tandaiDibaca}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookOpenCheck className="h-3.5 w-3.5" />
              )}
              {sudahBaca ? "Sudah dibaca" : "Sudah saya baca"}
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Identitas dokumen" description="Status dan masa berlaku dokumen terkendali">
          <div className="grid gap-3 sm:grid-cols-2">
            <Baris label="Nomor dokumen" nilai={dok.nomor_dokumen || "—"} />
            <Baris label="Revisi" nilai={dok.revisi_ke || "00"} />
            <Baris label="Tanggal terbit" nilai={formatTanggal(dok.tanggal_terbit)} />
            <Baris label="Tanggal berlaku" nilai={formatTanggal(dok.tanggal_berlaku)} />
            <Baris
              label="Review berikutnya"
              nilai={
                <span className="flex items-center gap-1.5">
                  {formatTanggal(dok.tanggal_review_berikut)}
                  {sisa === null ? null : (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        sisa < 0
                          ? "border-red-200 bg-red-100 text-red-700"
                          : sisa <= 30
                            ? "border-yellow-300 bg-yellow-100 text-yellow-800"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {sisa < 0 ? `Lewat ${Math.abs(sisa)} hari` : `${sisa} hari lagi`}
                    </span>
                  )}
                </span>
              }
            />
            <Baris label="Disahkan oleh" nilai={dok.disahkan_oleh || "—"} />
            <Baris label="Unit" nilai={dok.unit || "—"} />
            <Baris label="Diganti oleh" nilai={dok.dokumen_pengganti || "—"} />
            <Baris
              label="Berkas"
              nilai={
                dok.berkas ? (
                  <BukaBerkas value={dok.berkas} nama={dok.berkas_nama || "Buka dokumen"} />
                ) : (
                  "Belum diunggah"
                )
              }
            />
          </div>
          {dok.status !== "berlaku" ? (
            <p className="mt-3 rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[11px] leading-snug text-yellow-800">
              Dokumen ini tidak berstatus berlaku sehingga tidak digunakan sebagai acuan pelayanan.
            </p>
          ) : null}
        </Panel>

        <Panel
          title="Bukti sosialisasi"
          description="Daftar staf yang sudah membaca dokumen ini (MI 1.1)"
        >
          {!bolehKelola ? (
            <p className="text-[11px] leading-snug text-muted-foreground">
              Tekan tombol “Sudah saya baca” setelah memahami isi dokumen. Daftar pembaca hanya
              dapat dilihat oleh petugas mutu.
            </p>
          ) : !baca ? (
            <p className="text-[11px] text-muted-foreground">Memuat daftar pembaca…</p>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="mb-1 text-[11px] font-semibold text-foreground">
                  Sudah membaca ({baca.sudah.length})
                </p>
                {baca.sudah.length ? (
                  <ul className="max-h-[160px] space-y-1 overflow-y-auto text-[11px]">
                    {baca.sudah.map((s) => (
                      <li key={s.email} className="flex justify-between gap-2">
                        <span className="truncate">{s.nama}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {formatTanggalWaktu(s.waktu)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-muted-foreground">Belum ada.</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold text-foreground">
                  Belum membaca ({baca.belum.length})
                </p>
                {baca.belum.length ? (
                  <ul className="max-h-[160px] space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                    {baca.belum.map((s) => (
                      <li key={s.email} className="truncate">
                        {s.nama}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-emerald-700">Seluruh staf sudah membaca.</p>
                )}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}