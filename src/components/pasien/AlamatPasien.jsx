import { AlamatFields } from "@/components/pasien/AlamatFields";
import { domisiliBeda, domisiliKosong } from "@/lib/domisili";
import { WILAYAH_DEFAULT } from "@/lib/wilayah";

/** Alamat KTP (wajib) + alamat domisili bila pasien tinggal di tempat lain. */
export function AlamatPasien({ form, set, setPatch, alamatLama, manual, setManual, aksi }) {
  const beda = domisiliBeda(form);

  return (
    <div className="space-y-2">
      <AlamatFields
        form={form}
        set={set}
        setPatch={setPatch}
        alamatLama={alamatLama}
        manual={manual}
        setManual={setManual}
        aksi={beda ? null : aksi}
      />

      <label className="flex cursor-pointer items-center gap-2 rounded border border-border bg-white px-3 py-2 text-[12px] font-semibold text-foreground">
        <input
          type="checkbox"
          checked={!beda}
          onChange={(e) =>
            setPatch(
              e.target.checked
                ? domisiliKosong()
                : {
                    domisili_sama: false,
                    // Wilayah kerja sebagai awal (bisa diubah); kecamatan & desa dipilih petugas.
                    ...(form.domisili_provinsi_kode
                      ? {}
                      : Object.fromEntries(
                          Object.entries(WILAYAH_DEFAULT).map(([k, v]) => ["domisili_" + k, v])
                        )),
                  }
            )
          }
        />
        Domisili sama dengan KTP
      </label>

      {beda ? (
        <AlamatFields
          form={form}
          set={set}
          setPatch={setPatch}
          manual={manual}
          setManual={setManual}
          aksi={aksi}
          awalan="domisili_"
          judul="Alamat domisili"
          keterangan="Tempat tinggal sekarang — untuk menghubungi pasien"
        />
      ) : null}
    </div>
  );
}
