import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Lightbulb } from "lucide-react";
import { Field, Input } from "@/components/common/Field";
import { saranJalanFn } from "@/lib/server-fns";
import { bedaAngkaSaja, jarakEdit, kunciJalan, rapikanJalan } from "@/lib/jalan";

/**
 * Kolom jalan/kampung dengan saran nama dari pasien lain di desa yang sama,
 * peringatan "Maksud Anda…?" untuk salah tulis, dan perapian otomatis saat blur.
 */
export function JalanField({ value, onChange, desaKode, perlu }) {
  const muat = useServerFn(saranJalanFn);
  const [daftar, setDaftar] = useState([]);
  const [memuat, setMemuat] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [saran, setSaran] = useState("");
  const [abaikan, setAbaikan] = useState("");

  useEffect(() => {
    setDaftar([]);
    setSaran("");
    setAbaikan("");
    if (!desaKode) return undefined;
    let batal = false;
    setMemuat(true);
    muat({ data: { desa_kode: desaKode } })
      .then((d) => {
        if (!batal) setDaftar(Array.isArray(d) ? d : []);
      })
      .catch(() => {
        if (!batal) setDaftar([]);
      })
      .finally(() => {
        if (!batal) setMemuat(false);
      });
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desaKode]);

  const kunciKetik = kunciJalan(value);

  const cocok = useMemo(() => {
    if (kunciKetik.length < 2) return [];
    return daftar
      .filter((d) => {
        const k = kunciJalan(d.teks);
        if (k === kunciKetik) return false;
        return k.startsWith(kunciKetik) || k.split(" ").some((w) => w.startsWith(kunciKetik));
      })
      .slice(0, 8);
  }, [daftar, kunciKetik]);

  function pilih(teks) {
    setTerbuka(false);
    setSaran("");
    onChange(teks);
  }

  function saatBlur() {
    setTerbuka(false);
    const rapi = rapikanJalan(value);
    if (rapi !== value) onChange(rapi);
    setSaran("");
    const k = kunciJalan(rapi);
    if (k.length < 5) return;
    let terbaik = "";
    let jarak = 3;
    for (const d of daftar) {
      const kd = kunciJalan(d.teks);
      if (kd === k) return; // sudah sama persis
      const j = jarakEdit(k, kd);
      if (j >= 1 && j < jarak) {
        jarak = j;
        terbaik = d.teks;
      }
    }
    if (!terbaik || jarak > 2) return;
    if (bedaAngkaSaja(k, kunciJalan(terbaik))) return;
    if (terbaik === abaikan) return;
    setSaran(terbaik);
  }

  return (
    <Field
      label="Jalan/Kampung"
      hint="Kampung, jalan, gang, atau nomor rumah"
    >
      <div className="relative">
        <Input
          value={value || ""}
          autoComplete="off"
          className={perlu ? "border-yellow-400 bg-yellow-50/50" : ""}
          placeholder="Contoh: Kp. Babakan / Jl. Merdeka 5"
          onChange={(e) => {
            setTerbuka(true);
            setSaran("");
            onChange(e.target.value);
          }}
          onFocus={() => setTerbuka(true)}
          onBlur={saatBlur}
        />
        {/* Saran melayang di atas isian berikutnya: tata letak tidak bergeser saat muncul/hilang. */}
        {terbuka && desaKode && kunciKetik.length >= 2 && (memuat || cocok.length) ? (
          <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded border border-border bg-white shadow-md">
            {memuat ? (
              <p className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Memuat saran…
              </p>
            ) : (
              cocok.map((d) => (
                <button
                  key={d.teks}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pilih(d.teks)}
                  className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[12px] hover:bg-accent"
                >
                  <span className="truncate">{d.teks}</span>
                  <span className="tnum shrink-0 text-[10px] text-muted-foreground">
                    {d.jumlah}×
                  </span>
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>

      {saran ? (
        <div className="mt-1 flex items-center justify-between gap-2 rounded border border-yellow-300 bg-yellow-50 px-2 py-1.5 text-[11px] text-yellow-900">
          <span className="flex min-w-0 items-center gap-1.5">
            <Lightbulb className="h-3 w-3 shrink-0" />
            <span className="truncate">
              Maksud Anda: <b className="font-semibold">{saran}</b>?
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => pilih(saran)}
              className="rounded border border-yellow-400 bg-white px-1.5 py-0.5 font-semibold text-yellow-900 hover:bg-yellow-100"
            >
              Ganti
            </button>
            <button
              type="button"
              onClick={() => {
                setAbaikan(saran);
                setSaran("");
              }}
              className="rounded border border-transparent px-1.5 py-0.5 font-semibold text-yellow-800 hover:border-yellow-400"
            >
              Abaikan
            </button>
          </span>
        </div>
      ) : null}
    </Field>
  );
}