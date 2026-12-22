import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  Smartphone,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Textarea } from "@/components/common/Field";
import { QrVerifikasi } from "@/components/common/QrVerifikasi";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { mulaiPollingTerlihat } from "@/lib/polling";
import {
  keluarWaFn,
  mintaPairCodeWaFn,
  muatWhatsappFn,
  simpanPengaturanWaFn,
  tesKirimWaFn,
} from "@/lib/server-fns";
import {
  LABEL_JENIS_WA,
  STATUS_GATEWAY_WA,
  TEMPLATE_WA_SERAH_DEFAULT,
  TEMPLATE_WA_VALIDASI_DEFAULT,
} from "@/lib/whatsapp";
import { formatTanggalWaktu } from "@/lib/format";

export const Route = createFileRoute("/_authed/whatsapp")({
  component: WhatsappPage,
  head: () => ({
    meta: [{ title: "Integrasi WhatsApp · LIS Labkes Purwakarta" }],
  }),
});

function ToggleBaris({ checked, onChange, judul, keterangan, disabled = false }) {
  return (
    <label
      className={`flex items-start gap-2.5 rounded-lg border border-border p-2.5 text-[12.5px] ${
        disabled ? "bg-muted/40 opacity-60" : "cursor-pointer bg-white hover:bg-slate-50/70"
      }`}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0">
        <span className="block font-semibold text-foreground">{judul}</span>
        <span className="block text-[11.5px] text-muted-foreground">{keterangan}</span>
      </span>
    </label>
  );
}

function WhatsappPage() {
  const { user, isLoadingAuth } = useAuth();
  const boleh = isAdmin(user);

  const muatFn = useServerFn(muatWhatsappFn);
  const simpanFn = useServerFn(simpanPengaturanWaFn);
  const pairCodeFn = useServerFn(mintaPairCodeWaFn);
  const keluarFn = useServerFn(keluarWaFn);
  const tesFn = useServerFn(tesKirimWaFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pairBusy, setPairBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [tesBusy, setTesBusy] = useState(false);

  const [form, setForm] = useState({
    wa_aktif: false,
    wa_auto_validasi: false,
    wa_auto_serah: false,
    wa_kirim_pdf: true,
    wa_sertakan_skm: true,
    wa_auto_tandai_serah: false,
    wa_public_url: "",
    wa_template_validasi: TEMPLATE_WA_VALIDASI_DEFAULT,
    wa_template_serah: TEMPLATE_WA_SERAH_DEFAULT,
  });

  const [noPair, setNoPair] = useState("");
  const [kodePair, setKodePair] = useState("");
  const [noTes, setNoTes] = useState("");
  const [teksTes, setTeksTes] = useState(
    "Uji koneksi WhatsApp Gateway (whatsapp-rust) LIS Labkes Purwakarta berhasil."
  );

  const muat = useCallback(
    async ({ senyap = false } = {}) => {
      if (!boleh) return;
      if (!senyap) setLoading(true);
      try {
        const res = await muatFn();
        setData(res);
        if (!senyap && res?.pengaturan) {
          setForm({
            wa_aktif: res.pengaturan.wa_aktif === true,
            wa_auto_validasi: res.pengaturan.wa_auto_validasi === true,
            wa_auto_serah: res.pengaturan.wa_auto_serah === true,
            wa_kirim_pdf: res.pengaturan.wa_kirim_pdf !== false,
            wa_sertakan_skm: res.pengaturan.wa_sertakan_skm !== false,
            wa_auto_tandai_serah: res.pengaturan.wa_auto_tandai_serah === true,
            wa_public_url: res.pengaturan.wa_public_url || "",
            wa_template_validasi:
              res.pengaturan.wa_template_validasi || TEMPLATE_WA_VALIDASI_DEFAULT,
            wa_template_serah: res.pengaturan.wa_template_serah || TEMPLATE_WA_SERAH_DEFAULT,
          });
        }
        if (res?.gateway?.pair_code) setKodePair(res.gateway.pair_code);
      } catch (err) {
        if (!senyap) toast.error(err?.message || "Gagal memuat pengaturan WhatsApp");
      } finally {
        if (!senyap) setLoading(false);
      }
    },
    [boleh, muatFn]
  );

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!boleh) {
      setLoading(false);
      return;
    }
    muat();
  }, [isLoadingAuth, boleh, muat]);

  // Saat menunggu scan QR / starting, segarkan status tiap 4 detik otomatis.
  const statusGw = data?.gateway?.status || "belum_konfigurasi";
  useEffect(() => {
    if (!boleh || !data?.env_siap) return undefined;
    if (statusGw !== "qr_ready" && statusGw !== "starting") return undefined;
    return mulaiPollingTerlihat(() => muat({ senyap: true }), 4000, {
      langsung: false,
    });
  }, [boleh, data?.env_siap, statusGw, muat]);

  async function simpan(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await simpanFn({ data: form });
      toast.success("Pengaturan WhatsApp disimpan.");
      await muat({ senyap: true });
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pengaturan WhatsApp");
    } finally {
      setSaving(false);
    }
  }

  async function mintaKodePairing() {
    if (!noPair.trim()) {
      toast.error("Masukkan nomor HP akun WhatsApp lab (mis. 0812xxxxxxxx).");
      return;
    }
    setPairBusy(true);
    try {
      const res = await pairCodeFn({ data: { phone_number: noPair.trim() } });
      setKodePair(res?.code || "");
      toast.success("Kode pairing berhasil dibuat. Masukkan di WhatsApp HP Anda.");
      await muat({ senyap: true });
    } catch (err) {
      toast.error(err?.message || "Gagal meminta kode pairing");
    } finally {
      setPairBusy(false);
    }
  }

  async function putuskanSesi() {
    if (typeof window !== "undefined" && !window.confirm("Putuskan sesi WhatsApp saat ini?")) {
      return;
    }
    setLogoutBusy(true);
    try {
      await keluarFn();
      setKodePair("");
      toast.success("Sesi WhatsApp diputuskan. Menunggu QR baru…");
      setTimeout(() => muat({ senyap: true }), 2500);
    } catch (err) {
      toast.error(err?.message || "Gagal memutuskan sesi WhatsApp");
    } finally {
      setLogoutBusy(false);
    }
  }

  async function kirimTes(e) {
    e.preventDefault();
    if (!noTes.trim()) {
      toast.error("Isi nomor WhatsApp tujuan uji kirim.");
      return;
    }
    setTesBusy(true);
    try {
      await tesFn({ data: { phone: noTes.trim(), text: teksTes.trim() } });
      toast.success("Pesan uji berhasil dikirim via WhatsApp Gateway.");
      await muat({ senyap: true });
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim pesan uji");
    } finally {
      setTesBusy(false);
    }
  }

  if (isLoadingAuth) {
    return <p className="text-[13px] text-muted-foreground">Memuat…</p>;
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Integrasi WhatsApp" />
        <Panel title="Akses terbatas">
          <div className="flex items-start gap-2 text-[12px] text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Halaman ini hanya dapat dibuka oleh peran Admin.</p>
          </div>
        </Panel>
      </div>
    );
  }

  const gw = data?.gateway || {};
  const metaStatus = STATUS_GATEWAY_WA[statusGw] || {
    label: statusGw,
    tone: "gray",
  };
  const logs = data?.logs || [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Integrasi WhatsApp (whatsapp-rust)"
        description="Pengiriman otomatis PDF hasil lab & notifikasi saat validasi atau serah hasil melalui sidecar Rust"
        actions={
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-[12px]"
            disabled={loading}
            onClick={() => muat()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan status
          </Button>
        }
      />

      {loading && !data ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memeriksa layanan WhatsApp Gateway…
        </p>
      ) : (
        <>
          <Panel
            title="Status Koneksi & Tautkan Perangkat"
            description="Menggunakan sidecar oxidezap/whatsapp-rust (tanpa browser/Chromium, sesi tersimpan di SQLite)"
            actions={
              <div className="flex items-center gap-2">
                <StatusBadge tone={metaStatus.tone}>{metaStatus.label}</StatusBadge>
                {gw.connected ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-[11.5px] text-red-700"
                    disabled={logoutBusy}
                    onClick={putuskanSesi}
                  >
                    {logoutBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogOut className="h-3.5 w-3.5" />
                    )}
                    Logout WA
                  </Button>
                ) : null}
              </div>
            }
          >
            {!data?.env_siap ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-950">
                <p className="font-bold">Konfigurasi server belum aktif</p>
                <p className="mt-1 leading-relaxed">
                  Tambahkan <code className="font-mono">WA_GATEWAY_SECRET</code> di file{" "}
                  <code className="font-mono">.env</code> server (buat dengan{" "}
                  <code className="font-mono">openssl rand -hex 32</code>
                  ), lalu jalankan ulang{" "}
                  <code className="font-mono">docker compose up -d --build</code>.
                </p>
              </div>
            ) : gw.connected ? (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-[12.5px] text-emerald-950">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-bold">Perangkat WhatsApp terhubung dan siap mengirim pesan.</p>
                  {gw.connected_jid ? (
                    <p className="font-mono text-[11.5px] text-emerald-900/80">
                      Akun tertaut: {gw.connected_jid}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-slate-50 p-4 text-center">
                  <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-foreground">
                    <Smartphone className="h-4 w-4 text-primary" />
                    Opsi 1: Pindai QR dari WhatsApp HP
                  </p>
                  {gw.qr_code ? (
                    <>
                      <QrVerifikasi
                        teks={gw.qr_code}
                        className="h-52 w-52 rounded-lg bg-white p-2 shadow-sm"
                      />
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat. QR diperbarui
                        otomatis.
                      </p>
                    </>
                  ) : (
                    <p className="py-8 text-[12px] text-muted-foreground">
                      {gw.last_error || "Menunggu QR dari layanan wa-gateway…"}
                    </p>
                  )}
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border p-4">
                  <div className="space-y-2.5">
                    <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-foreground">
                      <KeyRound className="h-4 w-4 text-primary" />
                      Opsi 2: Tautkan dengan Kode Pairing (Nomor HP)
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      Masukkan nomor HP WhatsApp resmi lab, lalu ketikkan kode 8 karakter yang
                      muncul di menu <b>Tautkan dengan nomor telepon</b> pada HP Anda.
                    </p>
                    <div className="flex gap-2">
                      <Input
                        value={noPair}
                        placeholder="Contoh: 0812xxxxxxxx atau 62812xxxxxxxx"
                        onChange={(e) => setNoPair(e.target.value)}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={pairBusy}
                        onClick={mintaKodePairing}
                      >
                        {pairBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Minta Kode"}
                      </Button>
                    </div>
                    {kodePair ? (
                      <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-center">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800">
                          Kode Pairing WhatsApp
                        </p>
                        <p className="tnum mt-1 font-mono text-2xl font-black tracking-[0.2em] text-sky-950">
                          {kodePair}
                        </p>
                      </div>
                    ) : null}
                  </div>
                  {gw.last_error ? (
                    <p className="mt-3 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11.5px] text-red-800">
                      {gw.last_error}
                    </p>
                  ) : null}
                </div>
              </div>
            )}
          </Panel>

          <form onSubmit={simpan}>
            <Panel
              title="Pengaturan Otomatisasi & Template Pesan"
              description="Kendalikan kapan pesan & PDF Hasil Lab dikirim otomatis oleh server"
              actions={
                <Button type="submit" size="sm" className="h-8 gap-1.5" disabled={saving}>
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Simpan pengaturan
                </Button>
              }
            >
              <div className="space-y-3">
                <ToggleBaris
                  checked={form.wa_aktif}
                  onChange={(v) => setForm((f) => ({ ...f, wa_aktif: v }))}
                  judul="Aktifkan pengiriman otomatis WhatsApp Gateway"
                  keterangan="Saklar utama. Jika dimatikan, tidak ada pesan otomatis yang dikirim saat validasi maupun serah hasil (kirim manual masih bisa dicoba oleh petugas)."
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  <ToggleBaris
                    checked={form.wa_auto_validasi}
                    disabled={!form.wa_aktif}
                    onChange={(v) => setForm((f) => ({ ...f, wa_auto_validasi: v }))}
                    judul="Kirim otomatis saat hasil selesai divalidasi"
                    keterangan="Dipicu sekali begitu seluruh pemeriksaan pada order berstatus divalidasi (status order menjadi Selesai)."
                  />
                  <ToggleBaris
                    checked={form.wa_auto_serah}
                    disabled={!form.wa_aktif}
                    onChange={(v) => setForm((f) => ({ ...f, wa_auto_serah: v }))}
                    judul="Kirim otomatis saat Serah Hasil"
                    keterangan="Dipicu saat petugas mencatat serah hasil (termasuk bila media dipilih WhatsApp)."
                  />
                  <ToggleBaris
                    checked={form.wa_kirim_pdf}
                    onChange={(v) => setForm((f) => ({ ...f, wa_kirim_pdf: v }))}
                    judul="Lampirkan berkas PDF Hasil Lab (A4)"
                    keterangan="Server otomatis menyusun PDF hasil berkop resmi + kode verifikasi dan mengirimnya sebagai dokumen WhatsApp."
                  />
                  <ToggleBaris
                    checked={form.wa_sertakan_skm}
                    onChange={(v) => setForm((f) => ({ ...f, wa_sertakan_skm: v }))}
                    judul="Sertakan tautan SKM pada pesan WA hasil (Validasi & Serah Hasil)"
                    keterangan="Menyisipkan link Survei Kepuasan Masyarakat unik per kunjungan pada pesan hasil validasi maupun serah hasil."
                  />
                </div>

                <ToggleBaris
                  checked={form.wa_auto_tandai_serah}
                  disabled={!form.wa_aktif || !form.wa_auto_validasi || !form.wa_kirim_pdf}
                  onChange={(v) => setForm((f) => ({ ...f, wa_auto_tandai_serah: v }))}
                  judul="Otomatis tandai Serah Hasil (via WhatsApp) saat PDF validasi terkirim"
                  keterangan="Jika PDF hasil berhasil terkirim ke WhatsApp pasien saat validasi dan pembayaran sudah beres, order otomatis dicatat diserahkan (media: WhatsApp) sehingga tidak menumpuk di daftar Menunggu Diserahkan. Order belum bayar atau gagal kirim WA tetap menunggu serah manual."
                />

                <Field
                  label="URL Publik LIS (untuk tautan verifikasi & SKM di pesan otomatis)"
                  hint="Contoh: https://lis.labkespurwakarta.com (tanpa garis miring di akhir)"
                >
                  <Input
                    value={form.wa_public_url}
                    placeholder="https://lis.labkespurwakarta.com"
                    onChange={(e) => setForm((f) => ({ ...f, wa_public_url: e.target.value }))}
                  />
                </Field>

                <div className="grid gap-3 lg:grid-cols-2">
                  <Field
                    label="Template pesan saat Hasil Divalidasi"
                    hint="Variabel: {nama}, {no_lab}, {nama_lab}, {url_verifikasi}, {baris_verifikasi}, {url_skm}, {baris_skm}"
                  >
                    <Textarea
                      rows={5}
                      value={form.wa_template_validasi}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          wa_template_validasi: e.target.value,
                        }))
                      }
                    />
                  </Field>
                  <Field
                    label="Template pesan saat Serah Hasil"
                    hint="Variabel tambahan: {url_skm}, {baris_skm}"
                  >
                    <Textarea
                      rows={5}
                      value={form.wa_template_serah}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          wa_template_serah: e.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11.5px] text-muted-foreground"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        wa_template_validasi: TEMPLATE_WA_VALIDASI_DEFAULT,
                        wa_template_serah: TEMPLATE_WA_SERAH_DEFAULT,
                      }))
                    }
                  >
                    Kembalikan template bawaan
                  </Button>
                </div>
              </div>
            </Panel>
          </form>

          <Panel
            title="Uji Kirim Pesan"
            description="Pastikan koneksi WhatsApp Gateway dapat mengirim pesan keluar sebelum menyalakan otomatisasi"
          >
            <form onSubmit={kirimTes} className="grid gap-2.5 sm:grid-cols-3">
              <Field label="Nomor WhatsApp tujuan">
                <Input
                  value={noTes}
                  placeholder="Contoh: 0812xxxxxxxx"
                  onChange={(e) => setNoTes(e.target.value)}
                />
              </Field>
              <Field label="Pesan uji" className="sm:col-span-2">
                <div className="flex gap-2">
                  <Input value={teksTes} onChange={(e) => setTeksTes(e.target.value)} />
                  <Button
                    type="submit"
                    size="sm"
                    className="shrink-0 gap-1.5"
                    disabled={tesBusy || !gw.connected}
                  >
                    {tesBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Kirim tes
                  </Button>
                </div>
              </Field>
            </form>
          </Panel>

          <Panel
            title={`Riwayat Pengiriman WhatsApp (${logs.length} terakhir)`}
            description="Nomor tujuan disamarkan demi privasi pasien"
          >
            {!logs.length ? (
              <p className="flex items-center justify-center gap-2 py-6 text-[12px] text-muted-foreground">
                <MessageCircle className="h-4 w-4" />
                Belum ada riwayat pengiriman WhatsApp.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-2.5 py-1.5 font-semibold">Waktu</th>
                      <th className="px-2.5 py-1.5 font-semibold">No. Lab</th>
                      <th className="px-2.5 py-1.5 font-semibold">Jenis</th>
                      <th className="px-2.5 py-1.5 font-semibold">Tujuan</th>
                      <th className="px-2.5 py-1.5 font-semibold">PDF</th>
                      <th className="px-2.5 py-1.5 font-semibold">Status</th>
                      <th className="px-2.5 py-1.5 font-semibold">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-border last:border-0">
                        <td className="tnum whitespace-nowrap px-2.5 py-1.5">
                          {formatTanggalWaktu(l.waktu)}
                        </td>
                        <td className="tnum whitespace-nowrap px-2.5 py-1.5 font-semibold">
                          {l.no_lab || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          {LABEL_JENIS_WA[l.jenis] || l.jenis}
                          <span className="ml-1 text-[10.5px] text-muted-foreground">
                            ({l.pemicu})
                          </span>
                        </td>
                        <td className="tnum whitespace-nowrap px-2.5 py-1.5">
                          {l.tujuan_samar || "—"}
                        </td>
                        <td className="px-2.5 py-1.5">{l.lampiran_pdf ? "Ya" : "Teks"}</td>
                        <td className="px-2.5 py-1.5">
                          <StatusBadge tone={l.status === "terkirim" ? "green" : "red"}>
                            {l.status === "terkirim" ? "Terkirim" : "Gagal"}
                          </StatusBadge>
                        </td>
                        <td className="max-w-[260px] truncate px-2.5 py-1.5 text-[11px] text-muted-foreground">
                          {l.pesan_galat || l.message_id || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
