// Pemantapan mutu: bahan kontrol, run QC harian, evaluasi Westgard, tindakan perbaikan.
// Semua penulisan lewat auditedWrite (waktu & pelaku diisi server).
import { auditedWrite } from "@/lib/lab.server";
import { hariIniJakarta } from "@/lib/format";
import { statistik } from "@/lib/qc";

const IZIN = ["admin", "analis", "mutu"];
const ATURAN_DITOLAK = new Set(["1-3s", "2-2s", "R-4s"]);

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function angka(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bulat(v, d = 4) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  const p = 10 ** d;
  return Math.round(Number(v) * p) / p;
}

function pastikanTulis(me) {
  if (!(me?.role === "admin" || IZIN.includes(me?.lab_role))) {
    throw Object.assign(new Error("Anda tidak berwenang mengelola data pemantapan mutu"), {
      status: 403,
    });
  }
}

/** Bahan kontrol baru: lot dimulai pada status baseline (mean/SD memakai target insert). */
export async function simpanBahanQc(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;

  const test = daftar(
    await svc.entities.Test.filter(
      { kode: data.test_kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!test) throw new Error("Kode pemeriksaan tidak ditemukan.");
  if (!String(data.nama_bahan || "").trim()) throw new Error("Nama bahan kontrol wajib diisi.");
  if (!String(data.lot || "").trim()) throw new Error("Nomor lot wajib diisi.");

  const meanTarget = angka(data.mean_target);
  const sdTarget = angka(data.sd_target);
  if (meanTarget === null || sdTarget === null || sdTarget <= 0) {
    throw new Error("Mean dan SD target (insert) wajib diisi dan SD harus lebih besar dari 0.");
  }

  const isi = {
    nama_bahan: String(data.nama_bahan).trim(),
    produsen: String(data.produsen || "").trim(),
    level: String(data.level || "1"),
    lot: String(data.lot).trim(),
    tgl_kedaluwarsa: data.tgl_kedaluwarsa || null,
    test_kode: data.test_kode,
    alat: String(data.alat || test.alat || "").trim(),
    mean_target: meanTarget,
    sd_target: sdTarget,
  };
  if (!data.id) isi.status_lot = "baseline";

  return auditedWrite(base44, {
    tabel: "QcMaterial",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: isi,
  });
}

/** Kunci lot: mean/SD laboratorium dihitung dari seluruh run, minimal 20 run. */
export async function kunciLotQc(base44, { id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "mutu")) {
    throw Object.assign(new Error("Hanya peran mutu yang dapat mengunci lot QC"), {
      status: 403,
    });
  }
  const svc = base44.asServiceRole;
  const bahan = await svc.entities.QcMaterial.get(id);
  if (bahan.status_lot !== "baseline") throw new Error("Lot ini sudah dikunci sebelumnya.");

  const runs = daftar(
    await svc.entities.QcRun.filter(
      { qc_material_id: id, is_deleted: { $ne: true } },
      { limit: 500 }
    )
  );
  if (runs.length < 20) {
    throw new Error(`Minimal 20 run sebelum lot dikunci (saat ini ${runs.length} run).`);
  }
  const st = statistik(runs.map((r) => Number(r.nilai)));
  if (!st.sd) throw new Error("SD laboratorium belum dapat dihitung dari data run.");

  return auditedWrite(base44, {
    tabel: "QcMaterial",
    aksi: "update",
    id,
    me,
    data: {
      mean_lab: bulat(st.mean),
      sd_lab: bulat(st.sd),
      status_lot: "aktif",
    },
  });
}

/** Simpan nilai QC harian untuk banyak level/tes sekaligus + evaluasi Westgard. */
export async function simpanQcHarian(base44, { tanggal, runs }) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;

  const isi = (runs || []).filter((r) => String(r?.nilai ?? "").trim() !== "");
  if (!isi.length) throw new Error("Belum ada nilai QC yang diisi.");

  const ids = [...new Set(isi.map((r) => r.qc_material_id).filter(Boolean))];
  const bahan = daftar(
    await svc.entities.QcMaterial.filter(
      { id: { $in: ids }, is_deleted: { $ne: true } },
      { limit: 100 }
    )
  );
  const peta = new Map(bahan.map((m) => [m.id, m]));
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(tanggal)) ? tanggal : hariIniJakarta();
  const waktu = new Date().toISOString();

  const baris = isi.map((r) => {
    const m = peta.get(r.qc_material_id);
    if (!m) throw new Error("Bahan kontrol tidak ditemukan.");
    if (m.status_lot === "selesai") throw new Error(`Lot ${m.lot} sudah tidak dipakai.`);
    const nilai = angka(r.nilai);
    if (nilai === null) throw new Error(`Nilai ${m.nama_bahan} level ${m.level} tidak valid.`);

    const pakaiLab = m.status_lot === "aktif" && Number(m.mean_lab) && Number(m.sd_lab);
    const mean = Number(pakaiLab ? m.mean_lab : m.mean_target);
    const sd = Number(pakaiLab ? m.sd_lab : m.sd_target);
    if (!Number.isFinite(mean) || !Number.isFinite(sd) || sd <= 0) {
      throw new Error(`Mean/SD ${m.nama_bahan} level ${m.level} belum lengkap.`);
    }

    const z = (nilai - mean) / sd;
    const aturan = Math.abs(z) > 3 ? ["1-3s"] : Math.abs(z) > 2 ? ["1-2s"] : [];
    return {
      material: m,
      nilai,
      z,
      aturan,
      catatan: String(r.catatan || "").trim(),
      dasar: pakaiLab ? "lab" : "target",
    };
  });

  // 2-2s dan R-4s antar level pada batch yang sama (tes + alat yang sama).
  const grup = new Map();
  baris.forEach((b) => {
    const k = `${b.material.test_kode}|${b.material.alat || ""}`;
    if (!grup.has(k)) grup.set(k, []);
    grup.get(k).push(b);
  });
  for (const list of grup.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        if (Math.abs(a.z) > 2 && Math.abs(b.z) > 2 && Math.sign(a.z) === Math.sign(b.z)) {
          if (!a.aturan.includes("2-2s")) a.aturan.push("2-2s");
          if (!b.aturan.includes("2-2s")) b.aturan.push("2-2s");
        }
        if (Math.sign(a.z) !== Math.sign(b.z) && Math.abs(a.z - b.z) > 4) {
          if (!a.aturan.includes("R-4s")) a.aturan.push("R-4s");
          if (!b.aturan.includes("R-4s")) b.aturan.push("R-4s");
        }
      }
    }
  }

  // 2-2s terhadap run terakhir lot yang sama (lintas hari) — dibaca paralel.
  const prevPerBaris = await Promise.all(
    baris.map((b) =>
      svc.entities.QcRun.filter(
        { qc_material_id: b.material.id, is_deleted: { $ne: true } },
        { sort: "-waktu", limit: 1 }
      )
    )
  );
  baris.forEach((b, idx) => {
    const prev = daftar(prevPerBaris[idx])[0];
    const zPrev = Number(prev?.zscore);
    if (
      prev &&
      Number.isFinite(zPrev) &&
      Math.abs(b.z) > 2 &&
      Math.abs(zPrev) > 2 &&
      Math.sign(b.z) === Math.sign(zPrev) &&
      !b.aturan.includes("2-2s")
    ) {
      b.aturan.push("2-2s");
    }
  });

  const dibuat = [];
  for (const b of baris) {
    b.status = b.aturan.some((a) => ATURAN_DITOLAK.has(a))
      ? "ditolak"
      : b.aturan.length
        ? "peringatan"
        : "diterima";

    const { id } = await auditedWrite(base44, {
      tabel: "QcRun",
      aksi: "create",
      me,
      data: {
        qc_material_id: b.material.id,
        test_kode: b.material.test_kode,
        alat: b.material.alat || "",
        level: b.material.level,
        nilai: b.nilai,
        waktu,
        tanggal: tgl,
        petugas_email: me.email,
        zscore: bulat(b.z, 3),
        aturan_dilanggar: b.aturan,
        status: b.status,
        catatan: b.catatan,
      },
    });
    dibuat.push({
      id,
      qc_material_id: b.material.id,
      nama_bahan: b.material.nama_bahan,
      test_kode: b.material.test_kode,
      level: b.material.level,
      nilai: b.nilai,
      zscore: bulat(b.z, 3),
      aturan_dilanggar: b.aturan,
      status: b.status,
      dasar: b.dasar,
    });
  }

  // Lot baseline: hitung mean/SD laboratorium setelah 20 run pertama (baca paralel).
  const baselineBaris = baris.filter((b) => b.material.status_lot === "baseline");
  if (baselineBaris.length) {
    const semuaPerLot = await Promise.all(
      baselineBaris.map((b) =>
        svc.entities.QcRun.filter(
          { qc_material_id: b.material.id, is_deleted: { $ne: true } },
          { limit: 500 }
        )
      )
    );
    for (let i = 0; i < baselineBaris.length; i += 1) {
      const m = baselineBaris[i].material;
      const semua = daftar(semuaPerLot[i]);
      if (semua.length < 20) continue;
      const st = statistik(semua.map((r) => Number(r.nilai)));
      if (bulat(st.mean) === bulat(m.mean_lab) && bulat(st.sd) === bulat(m.sd_lab)) continue;
      await auditedWrite(base44, {
        tabel: "QcMaterial",
        aksi: "update",
        id: m.id,
        me,
        data: { mean_lab: bulat(st.mean), sd_lab: bulat(st.sd) },
      });
    }
  }

  return { tanggal: tgl, runs: dibuat };
}

/** QC kualitatif (urinalisis, serologi): kesesuaian dihitung otomatis. */
export async function simpanQcKualitatif(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;

  const test = daftar(
    await svc.entities.Test.filter(
      { kode: data.test_kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!test) throw new Error("Kode pemeriksaan tidak ditemukan.");
  const harapan = String(data.hasil_harapan || "").trim();
  const hasil = String(data.hasil || "").trim();
  if (!harapan || !hasil) throw new Error("Hasil harapan dan hasil pemeriksaan wajib diisi.");

  const sesuai = harapan.toLowerCase() === hasil.toLowerCase();
  const { id } = await auditedWrite(base44, {
    tabel: "QcQualitativeRun",
    aksi: "create",
    me,
    data: {
      test_kode: data.test_kode,
      jenis_kontrol: data.jenis_kontrol || "positif",
      lot: String(data.lot || "").trim(),
      hasil_harapan: harapan,
      hasil,
      sesuai,
      waktu: new Date().toISOString(),
      tanggal: hariIniJakarta(),
      petugas_email: me.email,
      catatan: String(data.catatan || "").trim(),
    },
  });
  return { id, sesuai };
}

export async function simpanTindakan(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  if (!String(data.masalah || "").trim()) throw new Error("Uraian masalah wajib diisi.");
  if (!String(data.tindakan || "").trim()) throw new Error("Tindakan perbaikan wajib diisi.");

  const { id } = await auditedWrite(base44, {
    tabel: "CorrectiveAction",
    aksi: "create",
    me,
    data: {
      sumber: data.sumber || "lainnya",
      sumber_id: data.sumber_id || "",
      tanggal: data.tanggal || hariIniJakarta(),
      masalah: String(data.masalah).trim(),
      analisis_penyebab: String(data.analisis_penyebab || "").trim(),
      tindakan: String(data.tindakan).trim(),
      hasil_verifikasi: String(data.hasil_verifikasi || "").trim(),
      petugas_email: me.email,
      status: "terbuka",
      disetujui_oleh: String(data.disetujui_oleh || "").trim(),
    },
  });
  return { id };
}

/** Tindakan hanya selesai bila sudah ada QC ulang yang diterima setelah penyimpangan. */
export async function selesaikanTindakan(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;
  const ca = await svc.entities.CorrectiveAction.get(data.id);
  if (ca.status === "selesai") throw new Error("Tindakan ini sudah dinyatakan selesai.");

  if (ca.sumber === "qc" && ca.sumber_id) {
    const run = await svc.entities.QcRun.get(ca.sumber_id).catch(() => null);
    if (run) {
      const ulang = daftar(
        await svc.entities.QcRun.filter(
          {
            qc_material_id: run.qc_material_id,
            status: "diterima",
            is_deleted: { $ne: true },
          },
          { sort: "-waktu", limit: 5 }
        )
      );
      const ada = ulang.some((r) => String(r.waktu) > String(run.waktu));
      if (!ada) {
        throw new Error(
          "Belum dapat diselesaikan: belum ada QC ulang yang diterima setelah run ditolak."
        );
      }
    } else {
      const kual = await svc.entities.QcQualitativeRun.get(ca.sumber_id).catch(() => null);
      if (kual) {
        const ulang = daftar(
          await svc.entities.QcQualitativeRun.filter(
            {
              test_kode: kual.test_kode,
              sesuai: true,
              is_deleted: { $ne: true },
            },
            { sort: "-waktu", limit: 5 }
          )
        );
        const ada = ulang.some((r) => String(r.waktu) > String(kual.waktu));
        if (!ada) {
          throw new Error(
            "Belum dapat diselesaikan: belum ada QC ulang yang sesuai setelah ketidaksesuaian."
          );
        }
      }
    }
  }

  return auditedWrite(base44, {
    tabel: "CorrectiveAction",
    aksi: "update",
    id: ca.id,
    me,
    data: {
      status: "selesai",
      hasil_verifikasi: String(data.hasil_verifikasi || ca.hasil_verifikasi || "").trim(),
      disetujui_oleh: String(data.disetujui_oleh || ca.disetujui_oleh || "").trim(),
      waktu_selesai: new Date().toISOString(),
    },
  });
}

/**
 * Penguncian hasil pasien: bila pengaturan aktif, tes numerik hanya boleh
 * disimpan ketika sudah ada QC diterima hari ini.
 */
export async function cekBlokirQc(svc, { tests, kodes }) {
  const setting = daftar(
    await svc.entities.Setting.filter(
      { kunci: "laboratorium", is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!setting?.blokir_hasil_tanpa_qc) return;

  const numerik = [...new Set((kodes || []).filter(Boolean))].filter(
    (k) => tests?.[k]?.tipe_hasil !== "kualitatif"
  );
  if (!numerik.length) return;

  const tgl = hariIniJakarta();
  const runs = daftar(
    await svc.entities.QcRun.filter(
      { test_kode: { $in: numerik }, tanggal: tgl, is_deleted: { $ne: true } },
      { sort: "-waktu", limit: 500 }
    )
  );

  const blokir = [];
  for (const k of numerik) {
    const punya = runs.filter((r) => r.test_kode === k);
    if (punya.some((r) => r.status === "diterima")) continue;

    const tolak = punya.filter((r) => r.status === "ditolak");
    if (tolak.length) {
      const tindakan = daftar(
        await svc.entities.CorrectiveAction.filter(
          {
            sumber: "qc",
            sumber_id: { $in: tolak.map((t) => t.id) },
            status: "selesai",
            is_deleted: { $ne: true },
          },
          { limit: 5 }
        )
      );
      if (!tindakan.length) {
        blokir.push(`${tests[k]?.nama || k}: QC ditolak dan tindakan perbaikan belum selesai`);
      }
      continue;
    }
    blokir.push(`${tests[k]?.nama || k}: belum ada QC diterima hari ini`);
  }

  if (blokir.length) {
    throw new Error(`Hasil tidak dapat disimpan - ${blokir.join("; ")}.`);
  }
}
/**
 * Status QC hari ini per kode tes numerik — untuk cek otomatis sebelum verifikasi (informasi,
 * tidak memblokir). Hasil: { [kode]: "diterima" | "ditolak" | "belum" }.
 */
export async function statusQcHariIni(svc, kodes) {
  const uniq = [...new Set((kodes || []).filter(Boolean))];
  if (!uniq.length) return {};
  const runs = daftar(
    await svc.entities.QcRun.filter(
      {
        test_kode: { $in: uniq },
        tanggal: hariIniJakarta(),
        is_deleted: { $ne: true },
      },
      { sort: "-waktu", limit: 500 }
    )
  );
  return Object.fromEntries(
    uniq.map((k) => {
      const punya = runs.filter((r) => r.test_kode === k);
      if (punya.some((r) => r.status === "diterima")) return [k, "diterima"];
      return [k, punya.some((r) => r.status === "ditolak") ? "ditolak" : "belum"];
    })
  );
}
