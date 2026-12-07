// Rekap klaim BPJS non kapitasi (kerja sama langsung BPJS Kesehatan KC Karawang).
// Sumber: Order penjamin BPJS yang tidak batal + OrderItem tes yang dijamin BPJS.
// Frekuensi klaim memakai aturan yang sama dengan form pendaftaran (tahap 1).
import { periksaFrekuensiBpjs } from "@/lib/frekuensi-bpjs";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);
const angka = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

async function perluKlaim(base44) {
  const me = await base44.auth.me();
  const boleh = me?.role === "admin" || ["admin", "kasir"].includes(me?.lab_role);
  if (!boleh) {
    throw Object.assign(
      new Error("Hanya admin dan kasir yang dapat membuka rekap klaim BPJS."),
      { status: 403 }
    );
  }
  return me;
}

/** Jalankan fn per potongan nilai (batas panjang filter $in). */
async function perBagian(nilai, ukuran, fn) {
  const hasil = [];
  for (let i = 0; i < nilai.length; i += ukuran) {
    hasil.push(...(await fn(nilai.slice(i, i + ukuran))));
  }
  return hasil;
}

const tanggalOrder = (o) => o.tgl_order || String(o.tgl_permintaan || "").slice(0, 10);

/** Susun rincian, rekap per tes, dan ringkasan klaim satu bulan pelayanan. */
export async function rekapKlaimBpjs(base44, { periode, jenis_layanan }) {
  await perluKlaim(base44);
  const svc = base44.asServiceRole;

  const pengaturan = daftar(await svc.entities.Setting.filter({}, { limit: 5 }));
  const setting =
    pengaturan.find((s) => s.kunci === "laboratorium") || pengaturan[0] || null;
  const kosong = {
    periode,
    jenis_layanan,
    baris: [],
    rekap: [],
    ringkasan: {
      pasien: 0,
      pemeriksaan: 0,
      total: 0,
      dikecualikan: 0,
      nilai_dikecualikan: 0,
      pcare_belum: 0,
    },
    setting,
  };

  const ordersPeriode = daftar(
    await svc.entities.Order.filter(
      {
        penjamin: "bpjs",
        tgl_order: { $gte: `${periode}-01`, $lte: `${periode}-31` },
        status: { $ne: "batal" },
        is_deleted: { $ne: true },
      },
      { sort: "tgl_order", limit: 1000 }
    )
  ).filter((o) => jenis_layanan === "semua" || o.jenis_layanan_bpjs === jenis_layanan);

  if (!ordersPeriode.length) return kosong;

  // Riwayat seluruh order BPJS pasien terkait (untuk cek frekuensi klaim).
  const pids = [...new Set(ordersPeriode.map((o) => o.patient_id).filter(Boolean))];
  const orderMap = new Map(ordersPeriode.map((o) => [o.id, o]));
  await perBagian(pids, 100, async (bagian) => {
    const rows = daftar(
      await svc.entities.Order.filter(
        {
          patient_id: { $in: bagian },
          penjamin: "bpjs",
          status: { $ne: "batal" },
          is_deleted: { $ne: true },
        },
        { sort: "tgl_order", limit: 1000 }
      )
    );
    rows.forEach((o) => orderMap.set(o.id, o));
  });

  const semuaOrder = [...orderMap.values()].sort((a, b) =>
    String(tanggalOrder(a)).localeCompare(String(tanggalOrder(b)))
  );

  const semuaItem = await perBagian([...orderMap.keys()], 100, async (bagian) =>
    daftar(
      await svc.entities.OrderItem.filter(
        { order_id: { $in: bagian }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    )
  );

  const [tests, pasien] = await Promise.all([
    svc.entities.Test.filter({}, { limit: 900 }).then(daftar),
    perBagian(pids, 100, async (bagian) =>
      daftar(await svc.entities.Patient.filter({ id: { $in: bagian } }, { limit: 200 }))
    ),
  ]);

  const testMap = new Map(tests.map((t) => [t.kode, t]));
  const nikMap = new Map(pasien.map((p) => [p.id, p.nik || ""]));
  const itemPerOrder = new Map();
  semuaItem.forEach((i) => {
    if (!itemPerOrder.has(i.order_id)) itemPerOrder.set(i.order_id, []);
    itemPerOrder.get(i.order_id).push(i);
  });

  const idPeriode = new Set(ordersPeriode.map((o) => o.id));
  const riwayat = new Map();
  const baris = [];

  semuaOrder.forEach((o) => {
    const tanggal = tanggalOrder(o);
    const pid = o.patient_id || "";
    const isi = (itemPerOrder.get(o.id) || [])
      .slice()
      .sort((a, b) => String(a.test_nama || "").localeCompare(String(b.test_nama || "")));

    isi.forEach((i) => {
      const t = testMap.get(i.test_kode);
      if (!t || !t.dijamin_bpjs) return;

      const lampau = riwayat.get(pid) || [];
      const peringatan = tanggal
        ? periksaFrekuensiBpjs({
            tes: [t],
            jenis_layanan: o.jenis_layanan_bpjs,
            riwayat: lampau,
            hariIni: tanggal,
          })
        : [];
      const lebih = peringatan.find((p) => p.jenis === "frekuensi");

      if (idPeriode.has(o.id)) {
        baris.push({
          order_id: o.id,
          patient_id: pid,
          tanggal,
          no_lab: o.no_lab || "",
          nama_pasien: o.nama_pasien || "",
          no_kartu_bpjs: o.no_kartu_bpjs || "",
          nik: nikMap.get(pid) || "",
          jenis_layanan: o.jenis_layanan_bpjs || "",
          test_kode: i.test_kode,
          test_nama: t.nama || i.test_nama || "",
          tarif: angka(t.tarif_bpjs),
          status_frekuensi: lebih ? "lebih" : "ok",
          alasan: lebih?.pesan || "",
          // Informasi bridging PCare (tidak memengaruhi total klaim).
          pcare_status: o.pcare_status || "belum_dikirim",
          pcare_no_kunjungan: o.pcare_no_kunjungan || "",
        });
      }

      if (tanggal) {
        lampau.push({
          test_kode: i.test_kode,
          grup: t.grup_frekuensi_bpjs || "",
          tanggal,
        });
        riwayat.set(pid, lampau);
      }
    });
  });

  baris.sort(
    (a, b) =>
      a.tanggal.localeCompare(b.tanggal) ||
      String(a.no_lab).localeCompare(String(b.no_lab)) ||
      a.test_nama.localeCompare(b.test_nama)
  );
  baris.forEach((b, idx) => {
    b.no = idx + 1;
  });

  const dihitung = baris.filter((b) => b.status_frekuensi === "ok");
  const petaTes = new Map();
  dihitung.forEach((b) => {
    const isi = petaTes.get(b.test_kode) || {
      test_kode: b.test_kode,
      test_nama: b.test_nama,
      jumlah: 0,
      tarif: b.tarif,
      subtotal: 0,
    };
    isi.jumlah += 1;
    isi.subtotal += b.tarif;
    petaTes.set(b.test_kode, isi);
  });

  const rekap = [...petaTes.values()].sort((a, b) =>
    a.test_nama.localeCompare(b.test_nama)
  );
  const dikecualikan = baris.filter((b) => b.status_frekuensi === "lebih");

  // Order yang belum tercatat di PCare (belum terkirim, gagal, atau manual tanpa no. kunjungan).
  const pcareBelum = ordersPeriode.filter((o) => {
    const st = o.pcare_status || "belum_dikirim";
    if (st === "terkirim") return false;
    if (st === "manual" && String(o.pcare_no_kunjungan || "").trim()) return false;
    return true;
  }).length;

  return {
    periode,
    jenis_layanan,
    baris,
    rekap,
    ringkasan: {
      pasien: new Set(dihitung.map((b) => b.patient_id)).size,
      pemeriksaan: dihitung.length,
      total: rekap.reduce((n, r) => n + r.subtotal, 0),
      dikecualikan: dikecualikan.length,
      nilai_dikecualikan: dikecualikan.reduce((n, b) => n + b.tarif, 0),
      pcare_belum: pcareBelum,
    },
    setting,
  };
}

/** Simpan snapshot rekap — memperbarui draf periode & jenis yang sama bila ada. */
export async function simpanKlaimBpjs(base44, data) {
  await perluKlaim(base44);
  const svc = base44.asServiceRole;

  const isi = {
    periode: data.periode,
    jenis_layanan: data.jenis_layanan,
    jumlah_pasien: data.jumlah_pasien,
    jumlah_pemeriksaan: data.jumlah_pemeriksaan,
    total: data.total,
    catatan: data.catatan || "",
    rincian: data.rincian || [],
    rekap: data.rekap || [],
  };

  const draf = daftar(
    await svc.entities.KlaimBpjs.filter(
      {
        periode: data.periode,
        jenis_layanan: data.jenis_layanan,
        status: "draf",
        is_deleted: { $ne: true },
      },
      { limit: 1 }
    )
  )[0];

  if (draf) return svc.entities.KlaimBpjs.update(draf.id, isi);
  return svc.entities.KlaimBpjs.create({ ...isi, status: "draf" });
}

/** Ubah status klaim, nomor FPK, tanggal ajuan, dan catatan. */
export async function ubahKlaimBpjs(base44, data) {
  await perluKlaim(base44);
  const svc = base44.asServiceRole;

  const patch = { status: data.status };
  if (data.nomor_fpk !== undefined) patch.nomor_fpk = data.nomor_fpk;
  if (data.tanggal_ajukan !== undefined) patch.tanggal_ajukan = data.tanggal_ajukan || "";
  if (data.catatan !== undefined) patch.catatan = data.catatan;
  if (data.nominal_layak !== undefined) patch.nominal_layak = data.nominal_layak;
  if (data.tanggal_surat !== undefined) patch.tanggal_surat = data.tanggal_surat || "";
  if (data.nomor_surat_pernyataan !== undefined)
    patch.nomor_surat_pernyataan = data.nomor_surat_pernyataan;
  if (data.nomor_kuitansi !== undefined) patch.nomor_kuitansi = data.nomor_kuitansi;

  return svc.entities.KlaimBpjs.update(data.id, patch);
}