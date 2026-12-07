import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FilePlus2, Loader2, Printer, Send, Wallet } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PrintArea } from "@/components/common/PrintArea";
import { DokumenTagihan } from "@/components/kasir/DokumenTagihan";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir } from "@/lib/roles";
import { buatTagihanInstansiFn, ubahTagihanInstansiFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, hariIniJakarta, rupiah } from "@/lib/format";
import { METODE_BAYAR } from "@/lib/kasir";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/tagihan-instansi")({
  component: TagihanInstansiPage,
  head: () => ({ meta: [{ title: "Tagihan Instansi · LIS Labkes Purwakarta" }] }),
});

const STATUS_TONE = { draf: "gray", terkirim: "yellow", lunas: "green" };

function TagihanInstansiPage() {
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const buatFn = useServerFn(buatTagihanInstansiFn);
  const ubahFn = useServerFn(ubahTagihanInstansiFn);

  const [rows, setRows] = useState([]);
  const [instansi, setInstansi] = useState([]);
  const [setting, setSetting] = useState(null);
  const [periode, setPeriode] = useState(() => hariIniJakarta().slice(0, 7));
  const [instansiId, setInstansiId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cetak, setCetak] = useState(null);
  const [cetakAktif, setCetakAktif] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [lunas, setLunas] = useState(null);
  const [metode, setMetode] = useState("transfer");
  const [referensi, setReferensi] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [t, i, s] = await Promise.all([
        daftarAktif("TagihanInstansi", {}, { sort: "-created_date", limit: 200 }),
        daftarAktif("Instansi", { aktif: true }, { sort: "nama", limit: 200 }),
        daftarAktif("Setting", { kunci: "utama" }, { limit: 1 }),
      ]);
      setRows(t);
      setInstansi(i);
      setSetting(s[0] || null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  useEffect(() => {
    let alive = true;
    if (!setting?.logo) {
      setLogoUrl("");
      return () => {
        alive = false;
      };
    }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: setting.logo })
      .then((r) => alive && setLogoUrl(r.signed_url))
      .catch(() => alive && setLogoUrl(""));
    return () => {
      alive = false;
    };
  }, [setting?.logo]);

  async function buat() {
    setBusy(true);
    try {
      const res = await buatFn({ data: { instansi_id: instansiId, periode } });
      toast.success(`Tagihan ${res.nomor} dibuat.`);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal membuat tagihan.");
    } finally {
      setBusy(false);
    }
  }

  async function tandai(t, status) {
    setBusy(true);
    try {
      await ubahFn({
        data: {
          id: t.id,
          status,
          ...(status === "lunas"
            ? { metode, no_referensi: referensi, tanggal_bayar: hariIniJakarta() }
            : { tanggal_kirim: hariIniJakarta() }),
        },
      });
      toast.success(status === "lunas" ? "Tagihan ditandai lunas." : "Tagihan ditandai terkirim.");
      setLunas(null);
      setReferensi("");
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal memperbarui tagihan.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Modul kasir tidak tersedia untuk peran Anda.</p>
      </div>
    );
  }

  const tampil = rows.filter((r) => !periode || r.periode === periode);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tagihan Instansi"
        description="Rekap tagihan per instansi per bulan, dokumen tagihan, dan penandaan pembayaran."
      />

      {transaksi ? (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3">
          <Field label="Instansi" className="w-64">
            <Select value={instansiId} onChange={(e) => setInstansiId(e.target.value)}>
              <option value="">— pilih instansi —</option>
              {instansi.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nama}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Periode" className="w-40">
            <Input type="month" value={periode} onChange={(e) => setPeriode(e.target.value)} />
          </Field>
          <Button size="sm" onClick={buat} disabled={busy || !instansiId || !periode}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePlus2 className="h-3.5 w-3.5" />}
            Buat dokumen tagihan
          </Button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-[12px]">
          <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Nomor</th>
              <th className="px-3 py-2">Instansi</th>
              <th className="px-3 py-2">Periode</th>
              <th className="px-3 py-2 text-right">Pasien</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                  Memuat tagihan…
                </td>
              </tr>
            ) : tampil.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                  Belum ada tagihan instansi pada periode ini.
                </td>
              </tr>
            ) : (
              tampil.map((t) => (
                <tr key={t.id} className="border-t border-border align-top">
                  <td className="tnum px-3 py-2 font-semibold">{t.nomor}</td>
                  <td className="px-3 py-2">{t.instansi_nama}</td>
                  <td className="px-3 py-2">{t.periode}</td>
                  <td className="tnum px-3 py-2 text-right">{(t.daftar || []).length}</td>
                  <td className="tnum px-3 py-2 text-right">{rupiah(t.total)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge tone={STATUS_TONE[t.status] || "gray"}>{t.status}</StatusBadge>
                    {t.tanggal_bayar ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Bayar {formatTanggal(t.tanggal_bayar)}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setCetak(t)}>
                        <Printer className="h-3.5 w-3.5" /> Cetak
                      </Button>
                      {transaksi && t.status === "draf" ? (
                        <Button size="sm" variant="outline" onClick={() => tandai(t, "terkirim")} disabled={busy}>
                          <Send className="h-3.5 w-3.5" /> Terkirim
                        </Button>
                      ) : null}
                      {transaksi && t.status !== "lunas" ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            setLunas(t);
                            setMetode("transfer");
                          }}
                          disabled={busy}
                        >
                          <Wallet className="h-3.5 w-3.5" /> Lunas
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!cetak} onOpenChange={(v) => !v && setCetak(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{cetak?.nomor}</DialogTitle>
            <DialogDescription>Pratinjau dokumen tagihan. Cetak atau simpan sebagai PDF.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto rounded border border-border bg-slate-100 p-3">
            {cetak ? (
              <div className="mx-auto w-fit bg-white shadow">
                <DokumenTagihan setting={setting} tagihan={cetak} logoUrl={logoUrl} />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button onClick={() => setCetakAktif(true)}>
              <Printer className="h-4 w-4" /> Cetak
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {cetak ? (
        <PrintArea aktif={cetakAktif} onSelesai={() => setCetakAktif(false)} page="A4">
          <DokumenTagihan setting={setting} tagihan={cetak} logoUrl={logoUrl} />
        </PrintArea>
      ) : null}

      <Dialog open={!!lunas} onOpenChange={(v) => !v && setLunas(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai lunas {lunas?.nomor}</DialogTitle>
            <DialogDescription>
              Total Rp {rupiah(lunas?.total || 0)} · {lunas?.instansi_nama}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Metode pembayaran" required>
              <Select value={metode} onChange={(e) => setMetode(e.target.value)}>
                {METODE_BAYAR.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="No. referensi / bukti">
              <Input value={referensi} onChange={(e) => setReferensi(e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLunas(null)}>
              Batal
            </Button>
            <Button onClick={() => tandai(lunas, "lunas")} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Tandai lunas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}