import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCheck, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Textarea } from "@/components/common/Field";
import { InstrumentAlert } from "@/components/beranda/InstrumentAlert";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canInputQc } from "@/lib/roles";
import { hariIniJakarta, formatTanggal } from "@/lib/format";
import { jadwalPerAlat, pengingatAlat } from "@/lib/alat";
import { simpanUjiFungsiFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/log-alat")({
  component: LogAlatPage,
  head: () => ({ meta: [{ title: "Log Harian Alat · LIS Labkes Purwakarta" }] }),
});

function LogAlatPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const simpan = useServerFn(simpanUjiFungsiFn);

  const [tanggal, setTanggal] = useState(hariIniJakarta());
  const [alat, setAlat] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cek, setCek] = useState({});

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [a, l] = await Promise.all([
        daftarAktif("Instrument", {}, { sort: "nama_alat", limit: 500 }),
        daftarAktif("InstrumentLog", {}, { sort: "-tanggal", limit: 2000 }),
      ]);
      setAlat(a);
      setLogs(l);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const aktif = useMemo(() => alat.filter((a) => a.status === "aktif"), [alat]);
  const pengingat = useMemo(() => pengingatAlat(alat, logs), [alat, logs]);
  const jadwal = useMemo(() => jadwalPerAlat(logs), [logs]);

  const sudahHariIni = useMemo(() => {
    const set = new Set();
    logs.forEach((l) => {
      if (l.jenis === "uji_fungsi_harian" && String(l.tanggal || "").slice(0, 10) === tanggal) {
        set.add(l.instrument_id);
      }
    });
    return set;
  }, [logs, tanggal]);

  function setBaris(id, patch) {
    setCek((prev) => ({ ...prev, [id]: { ...(prev[id] || { hasil: "baik", uraian: "" }), ...patch } }));
  }

  function toggle(id) {
    setCek((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = { hasil: "baik", uraian: "" };
      return next;
    });
  }

  function semuaBaik() {
    const next = {};
    aktif.forEach((a) => {
      if (sudahHariIni.has(a.id)) return;
      next[a.id] = { hasil: "baik", uraian: "" };
    });
    setCek(next);
  }

  async function kirim() {
    const baris = Object.entries(cek).map(([instrument_id, v]) => ({
      instrument_id,
      hasil: v.hasil,
      uraian: v.uraian,
    }));
    if (!baris.length) {
      toast.error("Pilih minimal satu alat yang diperiksa");
      return;
    }
    setSaving(true);
    try {
      const res = await simpan({ data: { tanggal, baris } });
      toast.success(`${res.dibuat} uji fungsi harian tersimpan`);
      setCek({});
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan uji fungsi");
    } finally {
      setSaving(false);
    }
  }

  const dipilih = Object.keys(cek).length;

  return (
    <div>
      <PageHeader
        title="Log Harian Alat"
        description="Ceklis uji fungsi harian banyak alat sekaligus · MFK 4.1"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-[12px]"
              onClick={semuaBaik}
              disabled={!boleh || !aktif.length}
            >
              Tandai semua baik
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={kirim}
              disabled={!boleh || saving || !dipilih}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Simpan ({dipilih})
            </Button>
          </>
        }
      />

      {pengingat.length ? (
        <div className="mb-3">
          <InstrumentAlert items={pengingat} />
        </div>
      ) : null}

      <Panel
        title="Ceklis uji fungsi harian"
        description="Centang alat yang diperiksa, tandai hasil, dan simpan."
        actions={
          <div className="w-[150px]">
            <Field label="Tanggal">
              <Input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                disabled={!boleh}
              />
            </Field>
          </div>
        }
      >
        {loading ? (
          <p className="text-[13px] text-muted-foreground">Memuat alat…</p>
        ) : aktif.length === 0 ? (
          <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
            Belum ada alat berstatus aktif.{" "}
            <Link to="/alat" className="font-semibold text-primary hover:underline">
              Tambah alat
            </Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="w-8 px-2 py-1" />
                  <th className="px-2 py-1 font-semibold">Alat</th>
                  <th className="px-2 py-1 font-semibold">Jadwal berikutnya</th>
                  <th className="px-2 py-1 font-semibold">Hasil</th>
                  <th className="px-2 py-1 font-semibold">Uraian / temuan</th>
                  <th className="px-2 py-1 font-semibold">Hari ini</th>
                </tr>
              </thead>
              <tbody>
                {aktif.map((a) => {
                  const v = cek[a.id];
                  const j = jadwal.get(a.id);
                  return (
                    <tr key={a.id} className="border-b border-border align-top last:border-0">
                      <td className="px-2 py-1.5">
                        <input
                          type="checkbox"
                          checked={!!v}
                          disabled={!boleh}
                          onChange={() => toggle(a.id)}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <p className="font-semibold text-foreground">{a.nama_alat}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {[a.lokasi, a.bagian].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </td>
                      <td className="px-2 py-1.5 tnum">
                        {j ? formatTanggal(j.jadwal) : "—"}
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={v?.hasil || "baik"}
                          disabled={!boleh || !v}
                          onChange={(e) => setBaris(a.id, { hasil: e.target.value })}
                          className="h-7 rounded border border-input bg-white px-1 text-[11px] disabled:bg-muted"
                        >
                          <option value="baik">Baik</option>
                          <option value="tidak_baik">Tidak baik</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <Textarea
                          rows={1}
                          className="min-w-[180px] text-[11px]"
                          value={v?.uraian || ""}
                          disabled={!boleh || !v}
                          placeholder="Catatan bila ada"
                          onChange={(e) => setBaris(a.id, { uraian: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        {sudahHariIni.has(a.id) ? (
                          <StatusBadge tone="green">Sudah</StatusBadge>
                        ) : (
                          <StatusBadge tone="gray">Belum</StatusBadge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!boleh ? (
          <p className="mt-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-800">
            Hanya analis dan petugas mutu yang dapat mengisi log alat.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}