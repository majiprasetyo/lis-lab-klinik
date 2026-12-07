import { useEffect, useState } from "react";
import { daftarAktif } from "@/lib/lab-api";

// Cache bersama: satu kali baca untuk seluruh formulir di halaman.
let keadaan = { siap: false, memuat: null, fields: [], chips: [] };
const pendengar = new Set();

function kabari() {
  pendengar.forEach((f) => f());
}

/** Muat master teks cepat (field + chip). `paksa` untuk menyegarkan setelah admin mengubah. */
export function muatQuickText(paksa = false) {
  if (paksa) keadaan = { ...keadaan, siap: false, memuat: null };
  if (keadaan.siap) return Promise.resolve(keadaan);
  if (keadaan.memuat) return keadaan.memuat;
  keadaan.memuat = Promise.all([
    daftarAktif("QuickTextField", {}, { sort: "urutan", limit: 300 }),
    daftarAktif("QuickText", {}, { sort: "urutan", limit: 1000 }),
  ])
    .then(([fields, chips]) => {
      keadaan = { siap: true, memuat: null, fields, chips };
      kabari();
      return keadaan;
    })
    .catch(() => {
      keadaan = { ...keadaan, memuat: null };
      return keadaan;
    });
  return keadaan.memuat;
}

/** Chip aktif + mode untuk satu kunci field. */
export function useQuickText(kunci) {
  const [, setVersi] = useState(0);

  useEffect(() => {
    const ubah = () => setVersi((v) => v + 1);
    pendengar.add(ubah);
    muatQuickText();
    return () => pendengar.delete(ubah);
  }, []);

  const field = keadaan.fields.find((f) => f.kunci === kunci && f.aktif !== false) || null;
  const chips = field
    ? keadaan.chips
        .filter((c) => c.kategori === kunci && c.aktif !== false)
        .sort((a, b) => (Number(a.urutan) || 99) - (Number(b.urutan) || 99))
        .map((c) => c.teks)
    : [];

  return { field, chips, mode: field?.mode === "tambah" ? "tambah" : "ganti" };
}