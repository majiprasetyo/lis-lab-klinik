import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Loader2, PlugZap, Save, XCircle } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { StatusBadge } from "@/components/common/StatusBadge";
import { daftarAktif } from "@/lib/lab-api";
import { cekPesertaPcareFn, simpanData, statusPcareFn } from "@/lib/server-fns";

const LABEL_SECRET = [
  ["cons_id", "PCARE_CONS_ID"],
  ["secret_key", "PCARE_SECRET_KEY"],
  ["user_key", "PCARE_USER_KEY"],
  ["username", "PCARE_USERNAME"],
  ["password", "PCARE_PASSWORD"],
  ["kd_aplikasi", "PCARE_KD_APLIKASI"],
  ["base_url", "PCARE_BASE_URL"],
];

/** Kartu Bridging PCare di Pengaturan — status secret & tes koneksi (admin). */
export function PcareSettingsCard() {
  const muatStatus = useServerFn(statusPcareFn);
  const cekPeserta = useServerFn(cekPesertaPcareFn);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [kartu, setKartu] = useState("");
  const [tes, setTes] = useState(false);
  const [hasil, setHasil] = useState(null);
  const simpan = useServerFn(simpanData);
  const [setting, setSetting] = useState(null);
  const [daftar, setDaftar] = useState({
    pcare_mode: "development",
    pcare_auto_validasi: false,
    kd_poli_pcare: "",
    kd_tkp_pcare: "10",
    kd_dokter_pcare: "",
    nama_dokter_pcare: "",
  });
  const [atlm, setAtlm] = useState([]);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    let hidup = true;
    Promise.all([
      daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 }).catch(() => []),
      daftarAktif("Staff", { is_deleted: { $ne: true } }, { sort: "nama", limit: 200 }).catch(
        () => []
      ),
    ]).then(([rows, staff]) => {
      if (!hidup) return;
      const rec = rows[0] || null;
      setSetting(rec);
      setDaftar({
        pcare_mode: rec?.pcare_mode || "development",
        pcare_auto_validasi: rec?.pcare_auto_validasi === true,
        kd_poli_pcare: rec?.kd_poli_pcare || "",
        kd_tkp_pcare: rec?.kd_tkp_pcare || "10",
        kd_dokter_pcare: rec?.kd_dokter_pcare || "",
        nama_dokter_pcare: rec?.nama_dokter_pcare || "",
      });
      setAtlm(staff.filter((s) => /analis/i.test(String(s.profesi || ""))));
    });
    return () => {
      hidup = false;
    };
  }, []);

  function ubah(kunci, nilai) {
    setDaftar((prev) => ({ ...prev, [kunci]: nilai }));
  }

  async function simpanPendaftaran() {
    setMenyimpan(true);
    try {
      const rows = await daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 });
      const rec = rows[0] || setting;
      const data = { kunci: "laboratorium", ...daftar };
      if (rec) {
        await simpan({ data: { tabel: "Setting", aksi: "update", id: rec.id, data } });
        setSetting(rec);
      } else {
        const res = await simpan({ data: { tabel: "Setting", aksi: "create", data } });
        setSetting(res?.record || null);
      }
      muatStatus()
        .then((s) => setStatus(s))
        .catch(() => {});
      toast.success("Pengaturan pendaftaran PCare disimpan");
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pengaturan PCare");
    } finally {
      setMenyimpan(false);
    }
  }

  useEffect(() => {
    let hidup = true;
    muatStatus()
      .then((s) => {
        if (hidup) setStatus(s);
      })
      .catch(() => {
        if (hidup) setStatus(null);
      })
      .finally(() => {
        if (hidup) setLoading(false);
      });
    return () => {
      hidup = false;
    };
  }, [muatStatus]);

  async function tesKoneksi() {
    setTes(true);
    setHasil(null);
    try {
      const res = await cekPeserta({ data: { no_kartu: kartu, paksa: true } });
      setHasil(res);
    } catch (err) {
      setHasil({ ok: false, message: err?.message || "Gagal menghubungi PCare." });
    } finally {
      setTes(false);
    }
  }

  return (
    <Panel
      title="Bridging PCare"
      description="Cek peserta BPJS dari form Pendaftaran. Kata sandi dan kunci tersimpan aman di server."
    >
      {loading ? (
        <p className="text-[12px] text-muted-foreground">Memeriksa konfigurasi…</p>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="font-semibold">Mode:</span>
            <StatusBadge tone={status?.mode === "production" ? "purple" : "blue"}>
              {status?.mode === "production" ? "Production" : "Development (dev)"}
            </StatusBadge>
            <span className="tnum text-[11px] text-muted-foreground">
              {status?.base_url || "—"}
            </span>
            <StatusBadge tone={status?.lengkap ? "green" : "red"}>
              {status?.lengkap ? "Kredensial lengkap" : "Kredensial belum lengkap"}
            </StatusBadge>
          </div>

          <ul className="grid gap-x-3 gap-y-1 text-[11px] sm:grid-cols-2">
            {LABEL_SECRET.map(([kunci, nama]) => {
              const ada = !!status?.terisi?.[kunci];
              return (
                <li key={kunci} className="flex items-center gap-1.5">
                  {ada ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="h-3 w-3 shrink-0 text-red-500" />
                  )}
                  <span className="font-mono text-[10px]">{nama}</span>
                  <span className="text-muted-foreground">{ada ? "terisi" : "belum"}</span>
                </li>
              );
            })}
          </ul>

          <p className="text-[11px] leading-snug text-muted-foreground">
            Nilai secret tidak pernah ditampilkan di aplikasi. Isi atau ubah di file .env pada
            server (lalu restart aplikasi). Kode aplikasi bawaan: {status?.kd_aplikasi || "095"}.
          </p>

          <div className="space-y-2 border-t border-border pt-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Pendaftaran &amp; kunjungan
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field
                label="Mode server PCare"
                hint="Dev: apijkn-dev · Production: new-apijkn (data asli)."
              >
                <Select
                  value={daftar.pcare_mode || "development"}
                  onChange={(e) => ubah("pcare_mode", e.target.value)}
                >
                  <option value="development">Development (dev)</option>
                  <option value="production">Production</option>
                </Select>
              </Field>
              <Field label="Kode poli PCare" hint="Sesuai katalog poli faskes.">
                <Input
                  value={daftar.kd_poli_pcare}
                  maxLength={20}
                  onChange={(e) => ubah("kd_poli_pcare", e.target.value)}
                />
              </Field>
              <Field label="Kode TKP" hint="Bawaan 10 (rawat jalan).">
                <Input
                  value={daftar.kd_tkp_pcare}
                  maxLength={10}
                  onChange={(e) => ubah("kd_tkp_pcare", e.target.value)}
                />
              </Field>
              <Field label="Kode dokter PCare">
                <Input
                  value={daftar.kd_dokter_pcare}
                  maxLength={40}
                  onChange={(e) => ubah("kd_dokter_pcare", e.target.value)}
                />
              </Field>
              <Field label="Nama tenaga medis default" hint="Boleh dipilih dari daftar ATLM.">
                <div className="flex gap-1">
                  <Input
                    value={daftar.nama_dokter_pcare}
                    maxLength={160}
                    onChange={(e) => ubah("nama_dokter_pcare", e.target.value)}
                  />
                  <Select
                    className="w-[110px]"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) ubah("nama_dokter_pcare", e.target.value);
                    }}
                  >
                    <option value="">ATLM…</option>
                    {atlm.map((s) => (
                      <option key={s.id} value={s.nama}>
                        {s.nama}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>
            </div>
            <div className="flex items-start gap-2.5 rounded border border-border bg-muted/30 px-2.5 py-2">
              <Switch
                checked={daftar.pcare_auto_validasi === true}
                onCheckedChange={(v) => ubah("pcare_auto_validasi", Boolean(v))}
              />
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-foreground">
                  Kirim otomatis ke PCare saat order BPJS selesai divalidasi
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  Bawaan mati. Bila aktif, order BPJS yang seluruh hasilnya selesai divalidasi akan
                  otomatis dikirim ke PCare di latar belakang. Order yang gagal tetap bisa dilihat
                  &amp; dikirim ulang di Antrean Kirim PCare.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={menyimpan}
              onClick={simpanPendaftaran}
            >
              {menyimpan ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan pengaturan pendaftaran
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2 border-t border-border pt-2.5">
            <Field label="Nomor kartu uji (13 digit)" className="w-[210px]">
              <Input
                value={kartu}
                inputMode="numeric"
                maxLength={13}
                placeholder="13 digit no. kartu BPJS"
                onChange={(e) => setKartu(e.target.value.replace(/[^\d]/g, ""))}
              />
            </Field>
            <Button
              type="button"
              size="sm"
              className="h-9 gap-1.5 text-[12px]"
              disabled={tes || kartu.length !== 13}
              onClick={tesKoneksi}
            >
              {tes ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlugZap className="h-3.5 w-3.5" />
              )}
              Tes Koneksi
            </Button>
          </div>

          {hasil ? (
            hasil.ok ? (
              <div className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-[12px] text-emerald-900">
                <p className="font-semibold">
                  Terhubung — {hasil.data?.nama || "peserta"} (
                  {hasil.data?.aktif ? "aktif" : "tidak aktif"})
                </p>
                <p className="text-[11px]">
                  {hasil.data?.faskes_terdaftar || "FKTP —"}
                  {hasil.data?.jenis_peserta ? ` · ${hasil.data.jenis_peserta}` : ""}
                </p>
              </div>
            ) : (
              <div className="rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] text-red-800">
                <p className="font-semibold">Koneksi gagal</p>
                <p className="text-[11px]">{hasil.message || "Tidak ada pesan dari PCare."}</p>
              </div>
            )
          ) : null}
        </div>
      )}
    </Panel>
  );
}