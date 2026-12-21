import { useEffect, useMemo, useRef } from "react";
import { Field, Input, Select } from "@/components/common/Field";
import { PengirimPicker } from "@/components/pendaftaran/PengirimPicker";
import { SaranDokterPengirim } from "@/components/pendaftaran/SaranDokterPengirim";
import { ASAL_PERUJUK, labelAsalPerujuk } from "@/lib/konsul";
import { asalPerujukFaskes } from "@/lib/fasyankes";
import { namaDokterValid } from "@/lib/nama-dokter";

/** Isian surat pengantar untuk order jalur bawa pengantar (pengantar_luar). */
export function SuratPengantarFields({ form, set }) {
  // Asal perujuk mengikuti jenis faskes bila namanya dipilih dari daftar.
  const asalOtomatis = useMemo(
    () => asalPerujukFaskes(form.nama_faskes_perujuk),
    [form.nama_faskes_perujuk]
  );

  // Setiap ganti faskes, asal perujuk mengikuti jenis faskes yang baru (tidak tertahan nilai lama).
  const faskesRef = useRef(form.nama_faskes_perujuk || "");
  useEffect(() => {
    const nama = form.nama_faskes_perujuk || "";
    if (nama === faskesRef.current) return;
    faskesRef.current = nama;
    set("asal_perujuk", asalOtomatis);
  }, [form.nama_faskes_perujuk, asalOtomatis, set]);

  return (
    <>
      <PengirimPicker
        form={form}
        set={set}
        fieldNama="nama_faskes_perujuk"
        label="Nama faskes perujuk"
        hint="Pilih fasyankes dari daftar (nomor telepon terisi otomatis) atau ketik manual bila tidak ada."
        placeholder="Ketik nama faskes perujuk, atau pilih dari daftar"
      />

      {asalOtomatis ? (
        <Field label="Asal perujuk" hint="Terisi otomatis dari jenis faskes perujuk di daftar">
          <div className="flex h-9 items-center rounded border border-input bg-muted px-2 text-[13px] font-semibold text-foreground">
            {labelAsalPerujuk(asalOtomatis)}
          </div>
        </Field>
      ) : (
        <Field
          label="Asal perujuk"
          required
          hint="Pilih manual karena nama faskes tidak ada di daftar"
        >
          <Select
            value={form.asal_perujuk || ""}
            onChange={(e) => set("asal_perujuk", e.target.value)}
          >
            <option value="">— Pilih asal perujuk —</option>
            {ASAL_PERUJUK.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field
        label="Nama dokter pengirim"
        required
        hint="Klik saran nama dokter yang pernah mengirim dari faskes ini, atau ketik manual"
      >
        <Input
          value={form.dokter_pengirim || ""}
          onChange={(e) => set("dokter_pengirim", e.target.value)}
          placeholder="Contoh: dr. Andi Saputra"
        />
        {String(form.dokter_pengirim || "").trim() && !namaDokterValid(form.dokter_pengirim) ? (
          <span className="mt-1 block text-[11px] font-medium text-red-600">
            Tulis nama lengkap dokter, bukan hanya gelar (mis. &quot;dr. Andi Saputra&quot;).
          </span>
        ) : null}
        <SaranDokterPengirim
          faskes={form.nama_faskes_perujuk}
          onPick={(nama) => set("dokter_pengirim", nama)}
        />
      </Field>

      <Field label="Telepon pengirim" required hint="Dihubungi bila ada nilai kritis">
        <Input
          type="tel"
          value={form.pengirim_telp || ""}
          onChange={(e) => set("pengirim_telp", e.target.value)}
        />
      </Field>

      <Field label="Nomor surat pengantar" hint="Opsional">
        <Input
          value={form.nomor_surat || ""}
          onChange={(e) => set("nomor_surat", e.target.value)}
          placeholder="Contoh: 445/123/PKM/2026"
        />
      </Field>

      <Field label="Tanggal surat" required>
        <Input
          type="date"
          value={form.tanggal_surat || ""}
          onChange={(e) => set("tanggal_surat", e.target.value)}
        />
      </Field>
    </>
  );
}