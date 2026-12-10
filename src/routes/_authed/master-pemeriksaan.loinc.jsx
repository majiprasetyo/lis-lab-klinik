import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Lock, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { StatusKodeLoinc } from "@/components/master/PilihLoinc";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { simpanLoincMassalFn, usulkanLoincMassalFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/master-pemeriksaan/loinc")({
  component: PemetaanLoincPage,
  head: () => ({ meta: [{ title: "Pemetaan LOINC · LIS Labkes Purwakarta" }] }),
});

const GAYA_YAKIN = {
  tinggi: "border-emerald-200 bg-emerald-50 text-emerald-700",
  sedang: "border-amber-200 bg-amber-50 text-amber-800",
  rendah: "border-red-200 bg-red-50 text-red-700",
};
const LABEL_YAKIN = { tinggi: "Cocok", sedang: "Periksa", rendah: "Ragu" };

const FILTER = [
  ["belum", "Belum terisi"],
  ["dipilih", "Akan disimpan"],
  ["semua", "Semua"],
];

/** Pilihan awal: tes yang belum punya kode & usulannya cukup yakin. */
function pilihanAwal(r) {
  if (r.lewati || r.loinc_code || !r.kandidat.length) return "";
  return r.keyakinan === "rendah" ? "" : r.kandidat[0].code;
}

function PemetaanLoincPage() {
  const { user, isLoadingAuth } = useAuth();
  const boleh = canManageMaster(user);
  const usulkan = useServerFn(usulkanLoincMassalFn);
  const simpan = useServerFn(simpanLoincMassalFn);

  const [rows, setRows] = useState([]);
  const [pilih, setPilih] = useState({});
  const [loading, setLoading] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);
  const [filter, setFilter] = useState("belum");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await usulkan()) || [];
      setRows(data);
      setPilih(Object.fromEntries(data.map((r) => [r.id, pilihanAwal(r)])));
    } catch (err) {
      toast.error(err?.message || "Gagal memuat usulan LOINC");
    } finally {
      setLoading(false);
    }
  }, [usulkan]);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!boleh) {
      setLoading(false);
      return;
    }
    muat();
  }, [isLoadingAuth, boleh, muat]);

  const ringkas = useMemo(() => {
    const lab = rows.filter((r) => !r.lewati);
    return {
      total: rows.length,
      lab: lab.length,
      terisi: lab.filter((r) => r.loinc_code && r.jenis_kode !== "salah").length,
      salah: lab.filter((r) => r.jenis_kode === "salah").length,
      lewati: rows.length - lab.length,
      dipilih: Object.values(pilih).filter(Boolean).length,
    };
  }, [rows, pilih]);

  const tampil = useMemo(
    () =>
      rows.filter((r) => {
        if (filter === "belum") return !r.lewati && (!r.loinc_code || r.jenis_kode === "salah");
        if (filter === "dipilih") return Boolean(pilih[r.id]);
        return true;
      }),
    [rows, filter, pilih]
  );

  async function simpanSemua() {
    const items = rows
      .filter((r) => pilih[r.id])
      .map((r) => {
        const k = r.kandidat.find((x) => x.code === pilih[r.id]);
        return { id: r.id, loinc_code: k.code, loinc_display: k.display || "" };
      });
    if (!items.length) return;
    setMenyimpan(true);
    let tersimpan = 0;
    const gagal = [];
    try {
      for (let i = 0; i < items.length; i += 100) {
        const res = await simpan({ data: { items: items.slice(i, i + 100) } });
        tersimpan += res?.tersimpan || 0;
        gagal.push(...(res?.gagal || []));
      }
      if (gagal.length)
        toast.error(`${tersimpan} tersimpan, ${gagal.length} gagal: ${gagal[0].pesan}`);
      else toast.success(`${tersimpan} kode LOINC tersimpan`);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan");
    } finally {
      setMenyimpan(false);
    }
  }

  if (isLoadingAuth) return <p className="text-[13px] text-muted-foreground">Memuat…</p>;

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Pemetaan LOINC" />
        <Panel title="Akses terbatas">
          <div className="flex items-start gap-2 text-[12px] text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Halaman ini hanya dapat dibuka oleh peran admin atau mutu.</p>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="pb-20">
      <div className="mb-2">
        <Link
          to="/master-pemeriksaan"
          className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          Master pemeriksaan
        </Link>
      </div>

      <PageHeader
        title="Pemetaan LOINC"
        description="Usulan otomatis dari daftar LOINC Laboratorium SATUSEHAT — periksa, lalu simpan sekaligus"
      />

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Tes lab", ringkas.lab],
          ["Sudah ada kode", ringkas.terisi],
          ["Belum / salah", ringkas.lab - ringkas.terisi],
          ["Bukan tes lab (dilewati)", ringkas.lewati],
        ].map(([l, v]) => (
          <div key={l} className="rounded border border-border bg-card px-3 py-2">
            <p className="text-[11px] text-muted-foreground">{l}</p>
            <p className="tnum text-[18px] font-bold">{loading ? "…" : v}</p>
          </div>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {FILTER.map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={
              "h-8 rounded border px-2.5 text-[12px] font-semibold " +
              (filter === k
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-muted")
            }
          >
            {l}
          </button>
        ))}
        <span className="ml-auto text-[11.5px] text-muted-foreground">
          <b className="text-emerald-700">Cocok</b> nama & spesimen sama ·{" "}
          <b className="text-amber-800">Periksa</b> mirip · <b className="text-red-700">Ragu</b>{" "}
          tidak dicentang otomatis
        </span>
      </div>

      {loading ? (
        <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Menyusun usulan…
        </p>
      ) : !tampil.length ? (
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          {filter === "belum" ? "Semua tes lab sudah punya kode LOINC." : "Tidak ada data."}
        </p>
      ) : (
        <ul className="space-y-2">
          {tampil.map((r) => {
            const dipilih = pilih[r.id] || "";
            const k = r.kandidat.find((x) => x.code === dipilih);
            return (
              <li key={r.id} className="rounded border border-border bg-card p-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold">
                      <span className="tnum text-muted-foreground">{r.kode}</span> · {r.nama}
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {[r.bagian, r.jenis_spesimen, r.satuan].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.loinc_code ? (
                      <span className="tnum text-[12px]">
                        Sekarang: <b>{r.loinc_code}</b>
                      </span>
                    ) : null}
                    <StatusKodeLoinc kode={r.loinc_code} />
                    {r.keyakinan && !r.lewati ? (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${GAYA_YAKIN[r.keyakinan]}`}
                      >
                        {LABEL_YAKIN[r.keyakinan]}
                      </span>
                    ) : null}
                  </div>
                </div>

                {r.lewati ? (
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    Bukan pemeriksaan spesimen lab — tidak ada di daftar LOINC laboratorium,
                    dilewati.
                  </p>
                ) : !r.kandidat.length ? (
                  <p className="mt-1.5 text-[12px] text-red-700">
                    Tidak ada usulan. Cari manual lewat “Ubah data pemeriksaan”.
                  </p>
                ) : (
                  <div className="mt-2">
                    <select
                      aria-label={`Kode LOINC untuk ${r.nama}`}
                      className="h-10 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                      value={dipilih}
                      onChange={(e) => setPilih((p) => ({ ...p, [r.id]: e.target.value }))}
                    >
                      <option value="">
                        {r.loinc_code ? "— Biarkan kode sekarang —" : "— Jangan diisi dulu —"}
                      </option>
                      {r.kandidat.map((x) => (
                        <option key={x.code} value={x.code}>
                          {x.code} · {x.nama} · {x.spesimen || "-"}
                          {x.satuan ? ` · ${x.satuan}` : ""}
                          {x.jenis === "kemkes" ? " · kode Kemenkes" : ""}
                        </option>
                      ))}
                    </select>
                    {k ? (
                      <p className="mt-1 break-words text-[11.5px] text-foreground/80">
                        {k.display}
                        {k.ph && k.ph !== "Permintaan & Hasil" ? (
                          <span className="ml-1 rounded bg-amber-100 px-1 font-semibold text-amber-800">
                            {k.ph === "Hasil" ? "Hanya hasil" : "Hanya permintaan"}
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 px-3 py-2 backdrop-blur md:left-auto md:right-4 md:bottom-4 md:rounded md:border">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px]">
            <b className="tnum">{ringkas.dipilih}</b> tes akan diisi
          </span>
          <Button
            className="h-10 gap-1.5"
            disabled={!ringkas.dipilih || menyimpan}
            onClick={simpanSemua}
          >
            {menyimpan ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Simpan
          </Button>
        </div>
      </div>
    </div>
  );
}
