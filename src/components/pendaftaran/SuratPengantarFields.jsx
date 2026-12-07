import { useEffect, useMemo, useRef } from "react";
import { Field, Input, Select } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { BerkasField } from "@/components/staff/BerkasField";
import { PengirimPicker } from "@/components/pendaftaran/PengirimPicker";
import { SaranDokterPengirim } from "@/components/pendaftaran/SaranDokterPengirim";
import { ASAL_PERUJUK, labelAsalPerujuk } from "@/lib/konsul";
import { asalPerujukFaskes } from "@/lib/fasyankes";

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
          placeholder="mis. dr. Andi Saputra"
        />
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
          placeholder="mis. 445/123/PKM/2026"
        />
      </Field>

      <Field label="Tanggal surat" required>
        <Input
          type="date"
          value={form.tanggal_surat || ""}
          onChange={(e) => set("tanggal_surat", e.target.value)}
        />
      </Field>

      <div className="md:col-span-2">
        <BerkasField
          label="Foto surat pengantar"
          accept="image/*,application/pdf"
          value={form.surat_pengantar || ""}
          nama={form.surat_pengantar_nama || ""}
          onChange={({ berkas, nama }) => {
            set("surat_pengantar", berkas);
            set("surat_pengantar_nama", nama);
          }}
          hint="Unggah foto/scan surat pengantar (stored privately)."
        />
      </div>

      <div className="rounded border border-dashed border-border bg-muted/30 p-3 md:col-span-2">
        <label className="flex items-start gap-2 text-[12px] font-semibold text-foreground">
          <input
            type="checkbox"
            className="mt-0.5 h-3.5 w-3.5 accent-teal-600"
            checked={!!form.pengantar_klarifikasi}
            onChange={(e) => set("pengantar_klarifikasi", e.target.checked)}
          />
          Pengantar perlu klarifikasi
        </label>
        {form.pengantar_klarifikasi ? (
          <QuickTextTextarea
            kunci="order.catatan_klarifikasi"
            rows={2}
            className="mt-2"
            value={form.catatan_klarifikasi || ""}
            onChange={(v) => set("catatan_klarifikasi", v)}
            placeholder="Tulis hal yang perlu diklarifikasi ke pengirim"
          />
        ) : null}
      </div>
    </>
  );
}