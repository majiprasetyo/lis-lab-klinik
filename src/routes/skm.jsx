import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ClipboardCheck, Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/common/Field";
import { kirimSkmFn, muatKonteksSkmFn } from "@/lib/server-fns";
import { PEKERJAAN_SKM, PENDIDIKAN_SKM, UNSUR_SKM } from "@/lib/skm";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/skm")({
  validateSearch: (search) => ({
    k: typeof search?.k === "string" ? search.k : "",
    s: typeof search?.s === "string" ? search.s : "",
    mode: typeof search?.mode === "string" ? search.mode : "",
  }),
  component: SkmPublikPage,
  head: () => ({
    meta: [
      { title: "Survei Kepuasan Masyarakat (SKM) · UPTD Labkes Purwakarta" },
      {
        name: "description",
        content:
          "Kuesioner Survei Kepuasan Masyarakat (SKM) sesuai Permenpan RB No. 14 Tahun 2017 · UPTD Laboratorium Kesehatan Kabupaten Purwakarta.",
      },
    ],
  }),
});

const AWAL_NILAI = {
  u1: 0,
  u2: 0,
  u3: 0,
  u4: 0,
  u5: 0,
  u6: 0,
  u7: 0,
  u8: 0,
  u9: 0,
};

function SkmPublikPage() {
  const { k: kode, s: sumberParam, mode } = Route.useSearch();
  const isKiosk = mode === "kiosk";
  const sumber =
    sumberParam && ["wa", "verifikasi", "kiosk", "qr_umum"].includes(sumberParam)
      ? sumberParam
      : isKiosk
        ? "kiosk"
        : kode
          ? "verifikasi"
          : "qr_umum";

  const muatKonteks = useServerFn(muatKonteksSkmFn);
  const kirim = useServerFn(kirimSkmFn);

  const [konteks, setKonteks] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [terkirim, setTerkirim] = useState(false);

  const [jenisKelamin, setJenisKelamin] = useState("");
  const [usia, setUsia] = useState("");
  const [pendidikan, setPendidikan] = useState("");
  const [pekerjaan, setPekerjaan] = useState("");
  const [pekerjaanLainnya, setPekerjaanLainnya] = useState("");
  const [jenisLayanan, setJenisLayanan] = useState("Pemeriksaan Laboratorium Klinik");
  const [nilai, setNilai] = useState(AWAL_NILAI);
  const [saran, setSaran] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    muatKonteks({ data: { kode: kode || undefined } })
      .then((res) => {
        if (!alive) return;
        setKonteks(res);
        if (res?.kunjungan) {
          if (res.kunjungan.jenis_kelamin) setJenisKelamin(res.kunjungan.jenis_kelamin);
          if (res.kunjungan.usia !== null && res.kunjungan.usia !== undefined) {
            setUsia(String(res.kunjungan.usia));
          }
          if (res.kunjungan.jenis_layanan) setJenisLayanan(res.kunjungan.jenis_layanan);
        }
      })
      .catch(() => {
        if (alive) setKonteks(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [kode, muatKonteks]);

  // Mode kiosk: otomatis reset 4 detik setelah terkirim agar siap untuk responden berikutnya.
  useEffect(() => {
    if (!terkirim || !isKiosk) return undefined;
    const t = setTimeout(() => resetForm(), 4000);
    return () => clearTimeout(t);
  }, [terkirim, isKiosk]);

  function resetForm() {
    setJenisKelamin("");
    setUsia("");
    setPendidikan("");
    setPekerjaan("");
    setPekerjaanLainnya("");
    setJenisLayanan("Pemeriksaan Laboratorium Klinik");
    setNilai(AWAL_NILAI);
    setSaran("");
    setTerkirim(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const terisi = useMemo(
    () => UNSUR_SKM.filter((u) => nilai[u.key] >= 1 && nilai[u.key] <= 4).length,
    [nilai]
  );

  const usiaAngka = Number(usia);
  const profilLengkap =
    (jenisKelamin === "L" || jenisKelamin === "P") &&
    Number.isInteger(usiaAngka) &&
    usiaAngka >= 5 &&
    usiaAngka <= 120 &&
    Boolean(pendidikan) &&
    Boolean(pekerjaan) &&
    (pekerjaan !== "LAINNYA" || pekerjaanLainnya.trim().length > 0);

  const siapKirim = profilLengkap && terisi === UNSUR_SKM.length;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!profilLengkap) {
      toast.error("Lengkapi profil responden (jenis kelamin, usia, pendidikan, pekerjaan).");
      return;
    }
    if (terisi < UNSUR_SKM.length) {
      toast.error(`Masih ada ${UNSUR_SKM.length - terisi} unsur penilaian yang belum dipilih.`);
      return;
    }
    setBusy(true);
    try {
      await kirim({
        data: {
          kode: kode || undefined,
          sumber,
          jenis_kelamin: jenisKelamin,
          usia: usiaAngka,
          pendidikan,
          pekerjaan,
          pekerjaan_lainnya: pekerjaan === "LAINNYA" ? pekerjaanLainnya.trim() : "",
          jenis_layanan: jenisLayanan.trim() || "Pemeriksaan Laboratorium Klinik",
          ...nilai,
          saran: saran.trim(),
        },
      });
      setTerkirim(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim survei. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const namaLab = konteks?.nama_lab || "UPTD Laboratorium Kesehatan Kabupaten Purwakarta";
  const kunjungan = konteks?.kunjungan || null;

  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-sky-700">
              Survei Kepuasan Masyarakat (SKM)
            </p>
            <p className="truncate text-[13px] font-bold text-slate-900">{namaLab}</p>
          </div>
          {!terkirim && !kunjungan?.sudah_isi ? (
            <span
              className={cn(
                "tnum shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-bold",
                terisi === UNSUR_SKM.length
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-sky-200 bg-sky-50 text-sky-800"
              )}
            >
              {terisi}/{UNSUR_SKM.length} unsur
            </span>
          ) : null}
        </div>
        {!terkirim && !kunjungan?.sudah_isi ? (
          <div className="h-1 w-full bg-slate-100">
            <div
              className="h-full bg-sky-600 transition-all duration-300"
              style={{ width: `${Math.round((terisi / UNSUR_SKM.length) * 100)}%` }}
            />
          </div>
        ) : null}
      </header>

      <div className="mx-auto max-w-2xl px-4 pt-5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-white p-10 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat kuesioner…
          </div>
        ) : kunjungan?.sudah_isi || terkirim ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-3 text-xl font-extrabold text-slate-900">
              Terima kasih atas penilaian Anda!
            </h1>
            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-slate-600">
              {kunjungan?.sudah_isi && !terkirim
                ? `Survei untuk kunjungan ${kunjungan.no_lab} sudah tercatat sebelumnya.`
                : "Masukan Anda sangat bermanfaat bagi kemajuan unit kami agar terus memperbaiki dan meningkatkan kualitas pelayanan laboratorium bagi masyarakat."}
            </p>
            {isKiosk ? (
              <div className="mt-5 space-y-2">
                <p className="text-[12px] text-muted-foreground">
                  Layar otomatis kembali dalam beberapa detik…
                </p>
                <Button type="button" onClick={resetForm} className="gap-1.5">
                  <RotateCcw className="h-4 w-4" />
                  Isi responden berikutnya
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-[16px] font-extrabold leading-snug text-slate-900">
                    Kuesioner Survei Kepuasan Masyarakat
                  </h1>
                  <p className="mt-0.5 text-[12px] text-slate-600">
                    Sesuai Permenpan RB No. 14 Tahun 2017 · identitas Anda dijaga kerahasiaannya.
                    Cukup ketuk pilihan jawaban di bawah ini.
                  </p>
                  {kunjungan ? (
                    <p className="mt-2 inline-block rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-800">
                      Kunjungan {kunjungan.no_lab} ({kunjungan.nama_samaran}) · profil dasar sudah
                      terisi otomatis
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-slate-800">
                I. Profil Responden
              </h2>
              <div className="mt-3 space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-[12.5px] font-semibold text-slate-800">
                      Jenis Kelamin<span className="ml-0.5 text-red-600">*</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: "L", label: "Laki-laki (L)" },
                        { value: "P", label: "Perempuan (P)" },
                      ].map((jk) => (
                        <button
                          key={jk.value}
                          type="button"
                          onClick={() => setJenisKelamin(jk.value)}
                          className={cn(
                            "h-10 rounded-xl border text-[13px] font-semibold transition-colors",
                            jenisKelamin === jk.value
                              ? "border-sky-600 bg-sky-50 text-sky-800 ring-1 ring-sky-600"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          {jk.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="skm-usia"
                      className="mb-1.5 block text-[12.5px] font-semibold text-slate-800"
                    >
                      Usia (tahun)<span className="ml-0.5 text-red-600">*</span>
                    </label>
                    <Input
                      id="skm-usia"
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={120}
                      placeholder="Contoh: 35"
                      value={usia}
                      onChange={(e) => setUsia(e.target.value)}
                      className="h-10 rounded-xl text-[14px]"
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[12.5px] font-semibold text-slate-800">
                    Pendidikan Terakhir<span className="ml-0.5 text-red-600">*</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PENDIDIKAN_SKM.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPendidikan(p)}
                        className={cn(
                          "h-9 min-w-[54px] rounded-xl border px-3 text-[12.5px] font-semibold transition-colors",
                          pendidikan === p
                            ? "border-sky-600 bg-sky-50 text-sky-800 ring-1 ring-sky-600"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[12.5px] font-semibold text-slate-800">
                    Pekerjaan Utama<span className="ml-0.5 text-red-600">*</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PEKERJAAN_SKM.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setPekerjaan(p.value)}
                        className={cn(
                          "h-9 rounded-xl border px-3 text-[12.5px] font-semibold transition-colors",
                          pekerjaan === p.value
                            ? "border-sky-600 bg-sky-50 text-sky-800 ring-1 ring-sky-600"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {pekerjaan === "LAINNYA" ? (
                    <Input
                      className="mt-2 h-9 rounded-xl"
                      maxLength={80}
                      placeholder="Sebutkan pekerjaan (mis. Pelajar, Ibu Rumah Tangga, Petani)"
                      value={pekerjaanLainnya}
                      onChange={(e) => setPekerjaanLainnya(e.target.value)}
                    />
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="skm-layanan"
                    className="mb-1.5 block text-[12.5px] font-semibold text-slate-800"
                  >
                    Jenis Layanan yang Diterima
                  </label>
                  <Input
                    id="skm-layanan"
                    maxLength={140}
                    value={jenisLayanan}
                    onChange={(e) => setJenisLayanan(e.target.value)}
                    className="h-9 rounded-xl"
                  />
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="px-1 text-[13px] font-extrabold uppercase tracking-wide text-slate-800">
                II. Pendapat Responden tentang Pelayanan (9 Unsur)
              </h2>

              {UNSUR_SKM.map((u, idx) => {
                const dipilih = nilai[u.key];
                return (
                  <div
                    key={u.key}
                    className={cn(
                      "rounded-2xl border bg-white p-4 shadow-sm transition-colors",
                      dipilih ? "border-emerald-200" : "border-slate-200"
                    )}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
                      {idx + 1}. {u.nama} ({u.kode})
                    </p>
                    <p className="mt-0.5 text-[14px] font-semibold leading-snug text-slate-900">
                      {u.pertanyaan}
                    </p>
                    <div
                      role="radiogroup"
                      aria-label={`${u.kode} ${u.nama}`}
                      className="mt-3 grid gap-2 sm:grid-cols-2"
                    >
                      {u.opsi.map((o) => {
                        const aktif = dipilih === o.nilai;
                        return (
                          <button
                            key={o.nilai}
                            type="button"
                            role="radio"
                            aria-checked={aktif}
                            onClick={() => setNilai((prev) => ({ ...prev, [u.key]: o.nilai }))}
                            className={cn(
                              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[13px] font-semibold transition-colors",
                              aktif
                                ? "border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-600"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold",
                                aktif
                                  ? "bg-sky-600 text-white"
                                  : "bg-slate-100 text-slate-600"
                              )}
                            >
                              {o.nilai}
                            </span>
                            <span className="leading-tight">{o.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <label
                htmlFor="skm-saran"
                className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-wide text-slate-800"
              >
                III. Saran, Kritik & Apresiasi (Opsional)
              </label>
              <Textarea
                id="skm-saran"
                rows={3}
                maxLength={1000}
                placeholder="Tulis saran atau masukan agar pelayanan kami semakin baik…"
                value={saran}
                onChange={(e) => setSaran(e.target.value)}
                className="rounded-xl"
              />
            </section>

            <div className="sticky bottom-3 z-10 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-slate-600">
                  {siapKirim
                    ? "Semua pertanyaan sudah lengkap. Siap dikirim!"
                    : !profilLengkap
                      ? "Lengkapi profil responden di bagian I."
                      : `Pilih ${UNSUR_SKM.length - terisi} unsur lagi untuk mengirim.`}
                </p>
                <Button
                  type="submit"
                  disabled={!siapKirim || busy}
                  className="h-11 min-w-[180px] gap-2 rounded-xl text-[14px] font-bold"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Kirim Penilaian
                </Button>
              </div>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-[11px] text-slate-500">
          {konteks?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"} ·{" "}
          {konteks?.kop_2 || "DINAS KESEHATAN"}
        </p>
      </div>
    </main>
  );
}
