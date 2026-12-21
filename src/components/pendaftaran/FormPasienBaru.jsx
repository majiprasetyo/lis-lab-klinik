import { useState } from "react";
import { Field, Input, Select } from "@/components/common/Field";
import { AlamatPasien } from "@/components/pasien/AlamatPasien";
import { TanggalLahirField } from "@/components/pasien/TanggalLahirField";
import { rapikanNama } from "@/lib/pasien";

/**
 * Data pasien baru sebelum order disimpan.
 * Pasien dibuat di database LIS saat order disimpan (NIK dipakai mencegah duplikat).
 */
export function FormPasienBaru({ data, set, setPatch }) {
  const [manual, setManual] = useState(false);

  return (
    <div className="space-y-2 rounded border border-primary/30 bg-accent/30 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Data pasien baru
        </p>
        <p className="text-[11px] text-muted-foreground">Alamat &amp; no. HP wajib diisi petugas</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Nama lengkap" required>
          <Input
            id="pasien-baru-nama"
            value={data.nama}
            maxLength={160}
            placeholder="Nama sesuai KTP"
            onChange={(e) => set("nama", e.target.value)}
            onBlur={(e) => set("nama", rapikanNama(e.target.value))}
          />
        </Field>
        <Field label="Tanggal lahir" required>
          <TanggalLahirField value={data.tgl_lahir} onChange={(v) => set("tgl_lahir", v)} />
        </Field>
        <Field label="Jenis kelamin" required>
          <Select
            value={data.jenis_kelamin || ""}
            onChange={(e) => set("jenis_kelamin", e.target.value)}
          >
            <option value="">— Pilih —</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </Select>
        </Field>
        <Field label="NIK" hint="16 digit — mencegah data pasien ganda.">
          <Input
            className="tnum"
            value={data.nik}
            inputMode="numeric"
            maxLength={16}
            placeholder="16 digit NIK"
            onChange={(e) => set("nik", e.target.value.replace(/\D/g, "").slice(0, 16))}
          />
        </Field>
        <Field label="No. kartu BPJS" hint="13 digit bila peserta BPJS.">
          <Input
            className="tnum"
            value={data.no_kartu_bpjs}
            inputMode="numeric"
            maxLength={13}
            placeholder="13 digit no. kartu BPJS"
            onChange={(e) =>
              set("no_kartu_bpjs", e.target.value.replace(/\D/g, "").slice(0, 13))
            }
          />
        </Field>
      </div>

      <AlamatPasien
        form={data}
        set={set}
        setPatch={setPatch}
        manual={manual}
        setManual={setManual}
      />

      <Field label="No. HP" required hint="Nomor aktif untuk pemberitahuan hasil.">
        <Input
          className="tnum"
          value={data.no_hp}
          inputMode="tel"
          maxLength={20}
          placeholder="Contoh: 0812xxxxxxxx"
          onChange={(e) => set("no_hp", e.target.value)}
        />
      </Field>
    </div>
  );
}