import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Download, Loader2, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import { PrintArea } from "@/components/common/PrintArea";
import { SuratNarkobaCetak } from "@/components/order/SuratNarkobaCetak";
import { base44 } from "@/api/base44Client";
import { muatSuratNarkobaFn, terbitkanSuratNarkobaFn } from "@/lib/server-fns";
import { unduhPdfA4 } from "@/lib/cetak-pdf";
import { adaHasilPositif, KEPERLUAN_SKBN } from "@/lib/surat-narkoba";
import { formatTanggalWaktu } from "@/lib/format";

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

async function tungguGambar(node) {
  const gambar = [...node.querySelectorAll("img")];
  await Promise.all(
    gambar.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((res) => {
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
            setTimeout(res, 3000);
          })
    )
  );
}

function keteranganStaff(s) {
  if (!s) return "";
  return [s.jabatan, s.nip ? `NIP ${s.nip}` : "", s.no_sip ? `SIP ${s.no_sip}` : ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Pratinjau + penerbitan Surat Keterangan Bebas Narkoba.
 * Hanya bisa terbit bila semua parameter narkoba pada order sudah divalidasi & NEGATIF.
 */
export function SuratNarkobaDialog({ open, onOpenChange, orderId, dokter = [], boleh }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [keperluan, setKeperluan] = useState("");
  const [ttdId, setTtdId] = useState("");
  const [surat, setSurat] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cetakAktif, setCetakAktif] = useState(false);
  const pdfRef = useRef(null);

  const muat = useServerFn(muatSuratNarkobaFn);
  const terbitkan = useServerFn(terbitkanSuratNarkobaFn);

  useEffect(() => {
    if (!open) {
      setSurat(null);
      setCetakAktif(false);
      return;
    }
    let alive = true;
    setLoading(true);
    muat({ data: { order_id: orderId } })
      .then((res) => {
        if (!alive) return;
        setData(res);
        const akhir = res.riwayatSurat?.[0];
        setKeperluan(akhir?.keperluan || "");
        setTtdId(akhir?.penandatangan_staff_id || res.dokterPj?.id || "");
      })
      .catch((err) => toast.error(err?.message || "Gagal memuat data surat"))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, orderId, muat]);

  useEffect(() => {
    const uri = data?.setting?.logo;
    if (!uri) {
      setLogoUrl("");
      return;
    }
    let alive = true;
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: uri })
      .then((r) => alive && setLogoUrl(r.signed_url))
      .catch(() => alive && setLogoUrl(""));
    return () => {
      alive = false;
    };
  }, [data?.setting?.logo]);

  const pilihanTtd = useMemo(() => {
    const ada = new Map(dokter.map((d) => [d.id, d]));
    if (data?.dokterPj && !ada.has(data.dokterPj.id)) {
      ada.set(data.dokterPj.id, { id: data.dokterPj.id, nama: data.dokterPj.nama });
    }
    return [...ada.values()];
  }, [dokter, data?.dokterPj]);

  const siap = data ? { ...data, logoUrl } : null;
  const ttd = pilihanTtd.find((d) => d.id === ttdId) || null;
  const draf = data
    ? {
        nomor_surat: data.riwayatSurat?.[0]?.nomor_surat || "",
        keperluan: keperluan.trim(),
        penandatangan_nama: ttd?.nama || data.setting?.nama_pimpinan || "",
        penandatangan_keterangan: ttd
          ? keteranganStaff(ttd) || data.dokterPj?.keterangan || ""
          : data.setting?.jabatan_pimpinan || "",
      }
    : null;

  const evaluasi = data?.evaluasi;
  const panel = (data?.items || []).filter((it) => it.tes_narkoba);
  const positif = adaHasilPositif(panel);

  async function terbit() {
    if (busy) return null;
    if (keperluan.trim().length < 3) {
      toast.error("Isi keperluan surat terlebih dahulu");
      return null;
    }
    setBusy(true);
    try {
      const res = await terbitkan({
        data: {
          order_id: orderId,
          keperluan: keperluan.trim(),
          penandatangan_staff_id: ttdId || undefined,
        },
      });
      setSurat(res);
      setData((d) => (d ? { ...d, riwayatSurat: [res, ...(d.riwayatSurat || [])] } : d));
      toast.success(`Surat ${res.nomor_surat} diterbitkan`);
      return res;
    } catch (err) {
      toast.error(err?.message || "Gagal menerbitkan surat");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function unduh() {
    const res = await terbit();
    if (!res) return;
    await tunggu(350);
    if (!pdfRef.current) return toast.error("Lembar surat belum siap, coba lagi.");
    try {
      await tungguGambar(pdfRef.current);
      await unduhPdfA4(pdfRef.current, `skbn-${data?.order?.no_lab || "lab"}.pdf`);
    } catch {
      toast.error("Gagal membuat PDF");
    }
  }

  async function cetak() {
    const res = await terbit();
    if (res) setCetakAktif(true);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[94vh] max-w-[860px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Surat Keterangan Bebas Narkoba</DialogTitle>
            <DialogDescription>
              Terbit hanya bila semua parameter narkoba sudah divalidasi dan hasilnya Negatif.
              Satu order mendapat satu nomor surat; cetak ulang memakai nomor yang sama.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <p className="flex items-center gap-2 py-8 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memeriksa hasil narkoba…
            </p>
          ) : !data ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Data tidak dapat dimuat.
            </p>
          ) : !evaluasi?.layak ? (
            <div
              className={
                "rounded border px-3 py-3 text-[12px] " +
                (positif
                  ? "border-red-300 bg-red-50 text-red-900"
                  : "border-yellow-300 bg-yellow-50 text-yellow-900")
              }
            >
              <p className="mb-1 flex items-center gap-1.5 text-[13px] font-bold">
                <AlertTriangle className="h-4 w-4" />
                {positif
                  ? "Hasil tidak negatif — surat bebas narkoba tidak dapat diterbitkan"
                  : "Surat belum dapat diterbitkan"}
              </p>
              <ul className="ml-5 list-disc space-y-0.5">
                {evaluasi?.alasan?.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              {positif ? (
                <p className="mt-2 text-[11px]">
                  Serahkan lembar hasil laboratorium biasa dan rujuk pasien ke dokter untuk
                  konfirmasi / tindak lanjut sesuai prosedur.
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Keperluan surat" required hint="Pilih atau ketik sendiri.">
                  <Input
                    list="keperluan-skbn"
                    value={keperluan}
                    maxLength={200}
                    disabled={!boleh}
                    placeholder="mis. Melamar pekerjaan"
                    onChange={(e) => setKeperluan(e.target.value)}
                  />
                  <datalist id="keperluan-skbn">
                    {KEPERLUAN_SKBN.map((k) => (
                      <option key={k} value={k} />
                    ))}
                  </datalist>
                </Field>
                <Field
                  label="Dokter penandatangan"
                  hint="Bawaan: dokter penanggung jawab order. Kosong = pimpinan laboratorium."
                >
                  <Select value={ttdId} disabled={!boleh} onChange={(e) => setTtdId(e.target.value)}>
                    <option value="">— Pimpinan laboratorium —</option>
                    {pilihanTtd.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nama}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="max-h-[52vh] overflow-auto rounded border border-border bg-slate-100 p-3">
                <div style={{ zoom: 0.72 }}>
                  <div className="mx-auto w-[794px] bg-white shadow-sm">
                    <SuratNarkobaCetak data={siap} surat={surat || draf} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  {data.riwayatSurat?.length
                    ? `Nomor ${data.riwayatSurat[0].nomor_surat} · sudah dicetak ${data.riwayatSurat.length} kali · terakhir ${formatTanggalWaktu(data.riwayatSurat[0].waktu_terbit)}`
                    : "Belum pernah diterbitkan — nomor surat dibuat otomatis saat diterbitkan."}
                </p>
                {boleh ? (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-[12px]"
                      disabled={busy}
                      onClick={cetak}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Terbitkan & cetak
                    </Button>
                    <Button
                      size="sm"
                      className="h-8 gap-1.5 text-[12px]"
                      disabled={busy}
                      onClick={unduh}
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Terbitkan & unduh PDF
                    </Button>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Peran Anda hanya dapat melihat pratinjau.
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {surat ? (
        <div
          ref={pdfRef}
          aria-hidden="true"
          style={{ position: "fixed", left: "-10000px", top: 0, width: 794 }}
        >
          <SuratNarkobaCetak data={siap} surat={surat} />
        </div>
      ) : null}

      <PrintArea aktif={cetakAktif} page="A4" onSelesai={() => setCetakAktif(false)}>
        <SuratNarkobaCetak data={siap} surat={surat} />
      </PrintArea>
    </>
  );
}
