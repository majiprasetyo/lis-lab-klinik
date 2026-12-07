import { useMemo, useState } from "react";
import { Loader2, Paperclip, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { JENIS_BAYAR, METODE_BAYAR } from "@/lib/kasir";
import { rupiah } from "@/lib/format";
import { base44 } from "@/api/base44Client";

/** Form pembayaran satu tagihan order. */
export function FormBayar({ data, busy, onSimpan }) {
  const [jenis, setJenis] = useState("bayar_langsung");
  const [metode, setMetode] = useState("tunai");
  const [diterima, setDiterima] = useState("");
  const [referensi, setReferensi] = useState("");
  const [bukti, setBukti] = useState(null);
  const [unggah, setUnggah] = useState(false);
  const [alasanId, setAlasanId] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [pemberi, setPemberi] = useState("");
  const [instansiId, setInstansiId] = useState("");

  const total = Number(data.total) || 0;
  const tunai = jenis === "bayar_langsung" && metode === "tunai";
  const kembalian = useMemo(() => {
    const n = Number(diterima);
    if (!Number.isFinite(n) || !tunai) return 0;
    return Math.max(0, n - total);
  }, [diterima, total, tunai]);

  async function pilihBukti(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUnggah(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setBukti({ file_uri, nama: file.name });
      toast.success("Bukti pembayaran diunggah (stored privately).");
    } catch (err) {
      toast.error(err?.message || "Gagal mengunggah bukti pembayaran.");
    } finally {
      setUnggah(false);
      e.target.value = "";
    }
  }

  function simpan() {
    const payload = {
      jenis_bayar: jenis,
      metode: jenis === "bayar_langsung" ? metode : undefined,
      jumlah_diterima: tunai ? Number(diterima) || 0 : total,
      no_referensi: jenis === "bayar_langsung" && metode !== "tunai" ? referensi : "",
      bukti_bayar: bukti?.file_uri || "",
      bukti_bayar_nama: bukti?.nama || "",
      alasan_pembebasan_id: jenis === "dibebaskan" ? alasanId : "",
      keterangan_bebas: jenis === "dibebaskan" ? keterangan : "",
      pemberi_persetujuan: jenis === "dibebaskan" ? pemberi : "",
      instansi_id: jenis === "tagihan_instansi" ? instansiId : "",
    };
    onSimpan(payload);
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Jenis pembayaran" required>
          <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            {JENIS_BAYAR.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </Select>
        </Field>

        {jenis === "bayar_langsung" ? (
          <Field label="Metode" required>
            <Select value={metode} onChange={(e) => setMetode(e.target.value)}>
              {METODE_BAYAR.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {jenis === "bayar_langsung" && metode === "tunai" ? (
          <Field label="Uang diterima (Rp)" required hint={`Total tagihan Rp ${rupiah(total)}`}>
            <Input
              type="number"
              min="0"
              value={diterima}
              onChange={(e) => setDiterima(e.target.value)}
              placeholder="0"
            />
          </Field>
        ) : null}

        {jenis === "bayar_langsung" && metode !== "tunai" ? (
          <Field label="No. referensi QRIS/transfer" required>
            <Input value={referensi} onChange={(e) => setReferensi(e.target.value)} />
          </Field>
        ) : null}

        {jenis === "dibebaskan" ? (
          <>
            <Field label="Alasan pembebasan" required>
              <Select value={alasanId} onChange={(e) => setAlasanId(e.target.value)}>
                <option value="">— pilih alasan —</option>
                {data.alasan.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nama pemberi persetujuan" required>
              <Input value={pemberi} onChange={(e) => setPemberi(e.target.value)} />
            </Field>
            <Field label="Keterangan" className="sm:col-span-2">
              <QuickTextTextarea
                kunci="kasir.keterangan_bebas"
                rows={2}
                value={keterangan}
                onChange={setKeterangan}
              />
            </Field>
          </>
        ) : null}

        {jenis === "tagihan_instansi" ? (
          <Field label="Instansi penjamin" required>
            <Select value={instansiId} onChange={(e) => setInstansiId(e.target.value)}>
              <option value="">— pilih instansi —</option>
              {data.instansi.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nama}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-2 py-1.5 text-[12px] font-semibold">
          {unggah ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
          {bukti ? "Ganti bukti bayar" : "Unggah bukti bayar (opsional)"}
          <input type="file" className="hidden" accept="image/*,application/pdf" onChange={pilihBukti} />
        </label>
        {bukti ? <span className="truncate text-[11px] text-muted-foreground">{bukti.nama}</span> : null}
      </div>

      {tunai ? (
        <div className="rounded border border-border bg-muted/50 px-3 py-2 text-[12px]">
          Kembalian: <span className="tnum font-semibold">Rp {rupiah(kembalian)}</span>
        </div>
      ) : null}

      <div className="flex justify-end">
        <Button onClick={simpan} disabled={busy || unggah}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Simpan pembayaran
        </Button>
      </div>
    </div>
  );
}