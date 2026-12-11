import { useEffect, useRef, useState } from "react";
import { AlertTriangle, MapPin, RotateCw } from "lucide-react";
import { ComboboxCari } from "@/components/common/ComboboxCari";
import { Field, Input, Textarea } from "@/components/common/Field";
import { JalanField } from "@/components/pasien/JalanField";
import {
  WILAYAH_DEFAULT,
  ambilDesa,
  ambilKabupaten,
  ambilKecamatan,
  ambilProvinsi,
  gabungAlamat,
  kodeSah,
  samaNama,
  wilayahDariNik,
} from "@/lib/wilayah";
import { ambilAlamat } from "@/lib/domisili";

/** Muat satu jenjang wilayah; `kode` kosong berarti belum bisa dimuat. */
function useDaftarWilayah(pengambil, kode, ulang) {
  const [data, setData] = useState([]);
  const [memuat, setMemuat] = useState(false);
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    if (!kode) {
      setData([]);
      setGagal(false);
      return undefined;
    }
    let batal = false;
    setMemuat(true);
    setGagal(false);
    pengambil(kode)
      .then((d) => {
        if (!batal) setData(d);
      })
      .catch(() => {
        if (batal) return;
        setData([]);
        setGagal(true);
      })
      .finally(() => {
        if (!batal) setMemuat(false);
      });
    return () => {
      batal = true;
    };
  }, [pengambil, kode, ulang]);

  return { data, memuat, gagal };
}

/**
 * Alamat terstruktur: Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan.
 * `awalan` "domisili_" memakai kolom domisili (tanpa isi otomatis dari NIK).
 */
export function AlamatFields({
  form: formAsli,
  set: setAsli,
  setPatch: setPatchAsli,
  alamatLama,
  manual,
  setManual,
  aksi,
  awalan = "",
  judul = "Alamat sesuai KTP",
  keterangan = "Salin dari KTP pasien",
}) {
  const form = awalan ? ambilAlamat(formAsli, awalan) : formAsli;
  const set = (k, v) => setAsli(awalan + k, v);
  const setPatch = (obj) =>
    setPatchAsli(
      awalan ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [awalan + k, v])) : obj
    );
  const [ulang, setUlang] = useState(0);
  const [dariNik, setDariNik] = useState(false);
  const [bukaWilayah, setBukaWilayah] = useState(false);
  const sudahIsi = useRef("");

  const provinsi = useDaftarWilayah(ambilProvinsi, "indonesia", ulang);
  const kabupaten = useDaftarWilayah(
    ambilKabupaten,
    kodeSah("provinsi", form.provinsi_kode) ? form.provinsi_kode : "",
    ulang
  );
  const kecamatan = useDaftarWilayah(
    ambilKecamatan,
    kodeSah("kabupaten", form.kabupaten_kode) ? form.kabupaten_kode : "",
    ulang
  );
  const desa = useDaftarWilayah(
    ambilDesa,
    kodeSah("kecamatan", form.kecamatan_kode) ? form.kecamatan_kode : "",
    ulang
  );

  const adaGagal = provinsi.gagal || kabupaten.gagal || kecamatan.gagal || desa.gagal;

  useEffect(() => {
    if (adaGagal) setManual(true);
  }, [adaGagal, setManual]);

  // Pasien lama tersimpan dengan kode non-Kemendagri (emsifa/BPS):
  // cocokkan ulang kode per jenjang berdasarkan nama wilayah.
  useEffect(() => {
    if (!form.provinsi || kodeSah("provinsi", form.provinsi_kode)) return;
    const ketemu = provinsi.data.find((w) => samaNama(w.nama, form.provinsi));
    if (ketemu) setPatch({ provinsi_kode: ketemu.kode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provinsi.data, form.provinsi, form.provinsi_kode]);

  useEffect(() => {
    if (!form.kabupaten || kodeSah("kabupaten", form.kabupaten_kode)) return;
    const ketemu = kabupaten.data.find((w) => samaNama(w.nama, form.kabupaten));
    if (ketemu) setPatch({ kabupaten_kode: ketemu.kode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kabupaten.data, form.kabupaten, form.kabupaten_kode]);

  useEffect(() => {
    if (!form.kecamatan || kodeSah("kecamatan", form.kecamatan_kode)) return;
    const ketemu = kecamatan.data.find((w) => samaNama(w.nama, form.kecamatan));
    if (ketemu) setPatch({ kecamatan_kode: ketemu.kode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kecamatan.data, form.kecamatan, form.kecamatan_kode]);

  useEffect(() => {
    if (!form.desa || kodeSah("desa", form.desa_kode)) return;
    const ketemu = desa.data.find((w) => samaNama(w.nama, form.desa));
    if (ketemu) setPatch({ desa_kode: ketemu.kode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desa.data, form.desa, form.desa_kode]);

  // NIK lengkap: isi provinsi/kabupaten/kecamatan bila petugas belum memilih.
  useEffect(() => {
    const nik = String(form.nik || "");
    if (nik.length !== 16) {
      setDariNik(false);
      return undefined;
    }
    if (form.kecamatan_kode) return undefined;
    const polos = (k) => String(k || "").replace(/\./g, "");
    if (
      form.kabupaten_kode &&
      polos(form.kabupaten_kode) !== polos(WILAYAH_DEFAULT.kabupaten_kode)
    ) {
      return undefined;
    }
    if (form.provinsi_kode && polos(form.provinsi_kode) !== polos(WILAYAH_DEFAULT.provinsi_kode)) {
      return undefined;
    }
    if (sudahIsi.current === nik) return undefined;
    sudahIsi.current = nik;

    let batal = false;
    (async () => {
      try {
        const target = wilayahDariNik(nik);
        if (!target) return;
        const daftarProvinsi = await ambilProvinsi();
        const prov = daftarProvinsi.find((w) => w.kode === target.provinsi);
        if (!prov || batal) return;
        const daftarKabupaten = await ambilKabupaten(prov.kode);
        const kab = daftarKabupaten.find((w) => w.kode === target.kabupaten);
        if (!kab || batal) return;
        const daftarKecamatan = await ambilKecamatan(kab.kode);
        const kec = daftarKecamatan.find((w) => w.kode === target.kecamatan);
        if (!kec || batal) return; // wilayah pemekaran — biarkan petugas memilih manual
        setPatch({
          provinsi_kode: prov.kode,
          provinsi: prov.nama,
          kabupaten_kode: kab.kode,
          kabupaten: kab.nama,
          kecamatan_kode: kec.kode,
          kecamatan: kec.nama,
          desa_kode: "",
          desa: "",
        });
        setDariNik(true);
      } catch {
        /* data wilayah gagal dimuat — petugas memilih manual */
      }
    })();

    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.nik, form.kecamatan_kode, form.kabupaten_kode, form.provinsi_kode]);

  function cobaLagi() {
    setManual(false);
    setUlang((n) => n + 1);
  }

  if (manual) {
    return (
      <div className="space-y-2">
        {awalan ? null : (
          <div className="flex items-start gap-2 rounded border border-yellow-300 bg-yellow-50 p-2.5 text-[12px] text-yellow-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Data wilayah tidak dapat dimuat (jaringan/offline). Isi alamat lengkap secara manual
              untuk sementara.
            </span>
          </div>
        )}
        <Field label={`${judul} (lengkap)`} required>
          <Textarea
            rows={2}
            value={form.alamat || ""}
            placeholder="Jalan/kampung, RT/RW, desa, kecamatan, kabupaten, provinsi"
            onChange={(e) => set("alamat", e.target.value)}
          />
        </Field>
        {awalan ? null : (
          <button
            type="button"
            onClick={cobaLagi}
            className="inline-flex items-center gap-1 rounded border border-border bg-white px-2 py-1 text-[11px] font-semibold text-primary hover:bg-accent"
          >
            <RotateCw className="h-3 w-3" />
            Muat ulang data wilayah
          </button>
        )}
      </div>
    );
  }

  const lengkap = gabungAlamat(form);
  const wilayahLengkap = Boolean(form.provinsi_kode && form.kabupaten_kode);
  const ringkas = wilayahLengkap && !bukaWilayah;

  // Kolom pertama yang masih kosong — ditandai garis kuning "isi ini berikutnya".
  const urutanIsi = [
    "provinsi_kode",
    "kabupaten_kode",
    "kecamatan_kode",
    "desa_kode",
    "alamat_jalan",
    "rt",
    "rw",
  ];
  const berikut = urutanIsi.find((k) => !String(form[k] || "").trim()) || "";
  const perlu = (k) => berikut === k;
  const kuning = "border-yellow-400 bg-yellow-50/50";

  return (
    <div className="space-y-2">
      {dariNik ? (
        <p className="flex items-start gap-1.5 rounded border border-sky-200 bg-sky-50 px-2 py-1.5 text-[12px] text-sky-900">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Kecamatan &amp; kabupaten terisi dari NIK — tinggal pilih desa.</span>
        </p>
      ) : null}

      <div className="rounded-lg border border-border bg-white p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[13px] font-bold text-foreground">{judul}</h3>
            {keterangan ? <p className="text-[11px] text-muted-foreground">{keterangan}</p> : null}
          </div>
          {aksi}
        </div>

        <div className="space-y-2">
          {ringkas ? (
            <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/40 px-2 py-1.5">
              <span className="min-w-0 truncate text-[12px] font-semibold text-foreground">
                {form.provinsi} · {form.kabupaten}
              </span>
              <button
                type="button"
                onClick={() => setBukaWilayah(true)}
                className="shrink-0 rounded border border-border bg-white px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-accent"
              >
                Ubah
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <ComboboxCari
                label="Provinsi"
                placeholder="Cari provinsi…"
                perlu={perlu("provinsi_kode")}
                value={form.provinsi_kode}
                nama={form.provinsi}
                items={provinsi.data}
                memuat={provinsi.memuat}
                onPilih={(i) => {
                  setDariNik(false);
                  setPatch({
                    provinsi_kode: i.kode,
                    provinsi: i.nama,
                    kabupaten_kode: "",
                    kabupaten: "",
                    kecamatan_kode: "",
                    kecamatan: "",
                    desa_kode: "",
                    desa: "",
                  });
                }}
              />
              <ComboboxCari
                label="Kabupaten/Kota"
                placeholder="Cari kabupaten/kota…"
                perlu={perlu("kabupaten_kode")}
                value={form.kabupaten_kode}
                nama={form.kabupaten}
                items={kabupaten.data}
                memuat={kabupaten.memuat}
                onPilih={(i) => {
                  setDariNik(false);
                  setPatch({
                    kabupaten_kode: i.kode,
                    kabupaten: i.nama,
                    kecamatan_kode: "",
                    kecamatan: "",
                    desa_kode: "",
                    desa: "",
                  });
                }}
              />
              {wilayahLengkap ? (
                <button
                  type="button"
                  onClick={() => setBukaWilayah(false)}
                  className="ml-auto block rounded border border-border bg-white px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground hover:bg-accent"
                >
                  Ringkas
                </button>
              ) : null}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <ComboboxCari
              label="Kecamatan"
              placeholder="Cari kecamatan…"
              perlu={perlu("kecamatan_kode")}
              value={form.kecamatan_kode}
              nama={form.kecamatan}
              items={kecamatan.data}
              memuat={kecamatan.memuat}
              onPilih={(i) => {
                setDariNik(false);
                setPatch({
                  kecamatan_kode: i.kode,
                  kecamatan: i.nama,
                  desa_kode: "",
                  desa: "",
                });
              }}
            />
            <ComboboxCari
              label="Desa/Kelurahan"
              placeholder={form.kecamatan_kode ? "Cari desa…" : "Pilih kec. dulu"}
              perlu={perlu("desa_kode")}
              value={form.desa_kode}
              nama={form.desa}
              items={desa.data}
              memuat={desa.memuat}
              disabled={!form.kecamatan_kode}
              onPilih={(i) => setPatch({ desa_kode: i.kode, desa: i.nama })}
            />
          </div>

          <JalanField
            value={form.alamat_jalan || ""}
            onChange={(v) => set("alamat_jalan", v)}
            desaKode={form.desa_kode}
            perlu={perlu("alamat_jalan")}
          />

          <div className="grid grid-cols-2 gap-2">
            <Field label="RT">
              <Input
                inputMode="numeric"
                placeholder="mis. 02"
                className={perlu("rt") ? kuning : ""}
                value={form.rt || ""}
                onChange={(e) => set("rt", e.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            </Field>
            <Field label="RW">
              <Input
                inputMode="numeric"
                placeholder="mis. 05"
                className={perlu("rw") ? kuning : ""}
                value={form.rw || ""}
                onChange={(e) => set("rw", e.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            </Field>
          </div>

          {alamatLama && !form.kecamatan_kode ? (
            <p className="rounded border border-dashed border-yellow-300 bg-yellow-50 px-2 py-1.5 text-[11px] text-yellow-900">
              Alamat lama: {alamatLama}. Lengkapi pilihan kecamatan dan desa.
            </p>
          ) : null}

          <p className="rounded border border-dashed border-border bg-muted/50 px-2 py-1 text-[11px]">
            <span className="text-muted-foreground">Alamat tersimpan: </span>
            <b className="font-semibold text-foreground">{lengkap || "—"}</b>
          </p>
        </div>
      </div>
    </div>
  );
}
