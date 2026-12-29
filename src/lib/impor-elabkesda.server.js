// Impor order dari e-Labkesda (elabkesda-purwakarta.epuskesmas.id) ke LIS.
// Dikirim oleh userscript tools/elabkesda-ke-lis.user.js yang berjalan di browser petugas.
// Pembayaran sudah dilakukan di e-Labkesda, jadi order masuk sebagai "lunas" dan langsung ke sampling.
// Satu ID laboratorium e-Labkesda hanya menjadi satu order LIS (dicek lewat Order.elabkesda_id).
import { auditedBulkCreate, auditedWrite } from "@/lib/lab.server";
import { buatSpesimenOrder } from "@/lib/spesimen.server";
import { denganKunci, denganTransaksi, nomorLab } from "@/lib/nomor.server";
import { pastikanPasien } from "@/lib/pasien.server";
import { rapikanNama } from "@/lib/pasien";
import { tanggalJakarta, usiaTeks } from "@/lib/waktu";
import { norm, petakanItem } from "@/lib/elabkesda-peta";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

/** "03-11-1976" → "1976-11-03"; format lain dikembalikan kosong. */
function tglIso(v) {
  const m = /(\d{2})-(\d{2})-(\d{4})/.exec(String(v || ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/** "14-12-2026 08:11:34" (WIB) → ISO UTC. */
function waktuIso(v) {
  const m = /(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(v || ""));
  if (!m) return "";
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6] || "00"}+07:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function jk(v) {
  const s = String(v || "").toLowerCase();
  if (s.startsWith("p")) return "P";
  if (s.startsWith("l")) return "L";
  return "";
}

async function cariPasien(svc, p) {
  const nik = String(p.nik || "").replace(/\D/g, "");
  if (nik.length === 16) return null; // pastikanPasien sudah mencocokkan NIK
  const tgl = tglIso(p.tgl_lahir);
  if (!tgl) return null;
  const nama = norm(rapikanNama(p.nama || ""));
  const calon = daftar(
    await svc.entities.Patient.filter({ tgl_lahir: tgl, is_deleted: { $ne: true } }, { limit: 50 })
  );
  return calon.find((c) => norm(c.nama) === nama) || null;
}

export function imporOrderElabkesda(base44, data = {}) {
  return denganTransaksi(["Order:no_lab", "Patient:no_rm"], () => prosesImpor(base44, data));
}

async function prosesImpor(base44, data) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;

  const elabkesda_id = String(data.elabkesda_id || "").trim();
  if (!/^\d+$/.test(elabkesda_id)) {
    throw Object.assign(new Error("elabkesda_id wajib (angka)."), {
      status: 400,
    });
  }

  // Sudah pernah diimpor → kembalikan order yang ada (aman dikirim ulang).
  const ada = daftar(
    await svc.entities.Order.filter({ elabkesda_id, is_deleted: { $ne: true } }, { limit: 1 })
  )[0];
  if (ada) return { status: "sudah_ada", id: ada.id, no_lab: ada.no_lab };

  const p = data.pasien || {};
  const nama = String(p.nama || "").trim();
  const tgl_lahir = tglIso(p.tgl_lahir);
  if (!nama || !tgl_lahir) {
    throw Object.assign(new Error("Nama dan tanggal lahir pasien wajib."), {
      status: 400,
    });
  }

  const pemeriksaan = Array.isArray(data.pemeriksaan) ? data.pemeriksaan : [];
  if (!pemeriksaan.length) {
    throw Object.assign(new Error("Belum ada pemeriksaan di e-Labkesda."), {
      status: 422,
    });
  }

  // Pasien: NIK sama → pakai yang ada; tanpa NIK → cocokkan nama + tanggal lahir; selain itu buat baru.
  const pasien =
    (await cariPasien(svc, p)) ||
    (await pastikanPasien(base44, {
      me,
      data: {
        nama,
        nik: p.nik || "",
        tgl_lahir,
        jenis_kelamin: jk(p.jenis_kelamin),
        alamat: String(p.alamat || "").trim(),
        no_hp: String(p.no_hp || "").trim(),
      },
    }));

  const tests = daftar(await svc.entities.Test.list({ limit: 2000 })).filter((t) => !t.is_deleted);
  const pakets = daftar(await svc.entities.Paket.list({ limit: 1000 })).filter(
    (p) => !p.is_deleted && p.aktif !== false
  );
  const items = [];
  const takTerpetakan = [];
  for (const x of pemeriksaan) {
    const peta = petakanItem({ tests, pakets }, x);
    takTerpetakan.push(...peta.tak_cocok);
    for (const t of peta.tests) {
      if (items.some((i) => i.test_kode === t.kode)) continue;
      items.push({
        test_kode: t.kode,
        test_nama: t.nama,
        bagian: t.bagian || "",
        jenis_spesimen: t.jenis_spesimen || "",
        volume_spesimen: "",
        paket_kode: peta.paket?.kode || "",
        paket_id: peta.paket?.id || "",
        paket_nama: peta.paket?.nama || "",
      });
    }
  }
  if (!items.length) {
    throw Object.assign(
      new Error(
        takTerpetakan.length
          ? `Tidak ada pemeriksaan yang cocok dengan master LIS: ${takTerpetakan.join(", ")}`
          : "Tidak ada pemeriksaan laboratorium untuk didaftarkan."
      ),
      { status: 422, data: { tak_terpetakan: takTerpetakan } }
    );
  }

  const now = new Date();
  const perujuk = String(data.dokter_perujuk || "").trim();
  const ruang = String(data.ruangan_asal || "").trim();
  const info = [
    `Impor otomatis e-Labkesda ID ${elabkesda_id}`,
    data.no_antrean ? `antrean ${data.no_antrean}` : "",
    p.no_erm ? `No. eRM ${p.no_erm}` : "",
    Array.isArray(data.paket) && data.paket.length
      ? `paket e-Labkesda: ${data.paket.join(", ")}`
      : "",
    takTerpetakan.length ? `TIDAK TERPETAKAN: ${takTerpetakan.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const { id, no_lab } = await denganKunci("Order:no_lab", async () => {
    const nomor = await nomorLab(svc, now);
    const created = await auditedWrite(base44, {
      tabel: "Order",
      aksi: "create",
      me,
      data: {
        elabkesda_id,
        patient_id: pasien.id,
        no_rm: pasien.no_rm || "",
        nama_pasien: pasien.nama || nama,
        tgl_lahir: pasien.tgl_lahir || tgl_lahir,
        jenis_kelamin: pasien.jenis_kelamin || jk(p.jenis_kelamin),
        no_lab: nomor,
        sumber_permintaan: "pengantar_luar",
        penjamin: "umum",
        prioritas: /^urgen/i.test(String(data.status_antrian || "")) ? "cito" : "rutin",
        asal_ruang: ruang ? `e-Labkesda · ${ruang}` : "e-Labkesda",
        asal_perujuk: String(data.puskesmas_asal || "").trim(),
        dokter_pengirim: perujuk,
        pengirim_nama: perujuk || (ruang ? `e-Labkesda (${ruang})` : "e-Labkesda"),
        diagnosis_klinis: String(data.diagnosis || "").trim() || "-",
        info_tambahan: info,
        tgl_order: tanggalJakarta(now),
        tgl_permintaan: waktuIso(data.tanggal) || now.toISOString(),
        usia_teks: usiaTeks(pasien.tgl_lahir || tgl_lahir, now),
        // Sudah dibayar di e-Labkesda: lewati kasir.
        status: "sampling",
        status_bayar: "lunas",
        bagian: [...new Set(items.map((i) => i.bagian).filter(Boolean))].join(", "),
        jumlah_tes: items.length,
        pcare_status: "tidak_perlu",
      },
    });
    return { id: created.id, no_lab: nomor };
  });

  await auditedBulkCreate(base44, {
    tabel: "OrderItem",
    me,
    items: items.map((item) => ({
      order_id: id,
      no_lab,
      ...item,
      status: "menunggu",
    })),
  });

  await buatSpesimenOrder(base44, { me, order: { id, no_lab }, items });

  return {
    status: "dibuat",
    id,
    no_lab,
    jumlah_tes: items.length,
    tak_terpetakan: takTerpetakan,
  };
}
