// Pemetaan LOINC massal untuk Master Pemeriksaan: usulan otomatis per tes, lalu simpan yang dipilih.
import { auditedWrite } from "@/lib/lab.server";
import { cariLoinc } from "@/lib/loinc.server";
import { jenisKode } from "@/lib/loinc";
import { tanpaSpesimen } from "@/lib/spesimen";

function bolehKelola(me) {
  return me?.role === "admin" || ["admin", "mutu"].includes(me?.lab_role);
}

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

/** Bukan pemeriksaan spesimen lab (tanda vital, fisik, Ishihara) — tidak ada di daftar LOINC lab. */
function bukanLab(t) {
  const j = String(t?.jenis_spesimen || "").trim();
  return tanpaSpesimen(j) || /pemeriksaan langsung/i.test(j);
}

/** Variasi kata kunci dari nama tes: utuh, tanpa kurung, isi kurung, bagian "/" . */
function kataKunci(nama) {
  const n = String(nama || "").trim();
  const tanpaKurung = n
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const isiKurung = [...n.matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim());
  const bagian = tanpaKurung.split(/[/,]/).map((x) => x.trim());
  return [...new Set([n, tanpaKurung, ...bagian, ...isiKurung].filter((x) => x.length >= 2))];
}

/** tinggi: nama & spesimen cocok dan tidak ada kode lain yang sama kuat; sedang: mirip; rendah: ragu. */
function keyakinan(kandidat) {
  const [k, k2] = kandidat;
  if (!k) return "";
  const namaOk = k.nama_persis || k.nama_cakup;
  const seri = k2 && k2.code !== k.code && Math.abs(k2.skor - k.skor) < 1;
  if (namaOk && k.spesimen_cocok && !seri) return "tinggi";
  if (namaOk || (k.spesimen_cocok && k.satuan_cocok)) return "sedang";
  return "rendah";
}

export function usulanUntukTes(t) {
  if (bukanLab(t)) return { lewati: true, kandidat: [], keyakinan: "" };
  const peta = new Map();
  for (const q of kataKunci(t.nama)) {
    const { hasil } = cariLoinc({ q, spesimen: t.jenis_spesimen, satuan: t.satuan, limit: 8 });
    hasil.forEach((k) => {
      const ada = peta.get(k.code);
      if (!ada || ada.skor < k.skor) peta.set(k.code, k);
    });
  }
  const kandidat = [...peta.values()].sort((a, b) => b.skor - a.skor).slice(0, 6);
  return { lewati: false, kandidat, keyakinan: keyakinan(kandidat) };
}

/** Semua tes aktif beserta kode sekarang dan usulan LOINC. */
export async function usulkanLoincMassal(base44) {
  const me = await base44.auth.me();
  if (!bolehKelola(me)) throw Object.assign(new Error("Hanya admin/mutu"), { status: 403 });
  const tests = daftar(
    await base44.asServiceRole.entities.Test.filter(
      { is_deleted: { $ne: true } },
      { sort: "urutan", limit: 2000 }
    )
  );
  return tests.map((t) => ({
    id: t.id,
    kode: t.kode,
    nama: t.nama,
    bagian: t.bagian || "",
    jenis_spesimen: t.jenis_spesimen || "",
    satuan: t.satuan || "",
    loinc_code: t.loinc_code || "",
    loinc_display: t.loinc_display || "",
    jenis_kode: jenisKode(t.loinc_code),
    ...usulanUntukTes(t),
  }));
}

/** Simpan kode LOINC terpilih (maks. 100 tes per panggilan). */
export async function simpanLoincMassal(base44, { items } = {}) {
  const me = await base44.auth.me();
  if (!bolehKelola(me)) throw Object.assign(new Error("Hanya admin/mutu"), { status: 403 });
  const hasil = { tersimpan: 0, gagal: [] };
  for (const it of (items || []).slice(0, 100)) {
    const kode = String(it.loinc_code || "")
      .trim()
      .toUpperCase();
    if (jenisKode(kode) === "salah" || !kode) {
      hasil.gagal.push({ id: it.id, pesan: `Kode ${kode || "kosong"} tidak valid` });
      continue;
    }
    try {
      await auditedWrite(base44, {
        tabel: "Test",
        aksi: "update",
        id: it.id,
        me,
        data: { loinc_code: kode, loinc_display: String(it.loinc_display || "").trim() },
      });
      hasil.tersimpan += 1;
    } catch (err) {
      hasil.gagal.push({ id: it.id, pesan: err?.message || "Gagal menyimpan" });
    }
  }
  return hasil;
}
