// DiagnosticReport SATUSEHAT: pratinjau, PUT untuk melengkapi `result`, dan cek
// langsung (GET) ke SATUSEHAT — tanpa POST resource baru.
import { LABEL_STATUS_KIRIM } from "@/lib/satusehat";
import {
  bacaPengaturan,
  catatLog,
  fhirGet,
  fhirKirim,
  kredensial,
  mintaToken,
  pesanFhir,
  teks,
  wajibAdmin,
} from "@/lib/satusehat-api.server";
import { bentukDiagnosticReport, susunContext, susunData } from "@/lib/satusehat-fhir.server";
import {
  hitungStatusPengiriman,
  kunciResource,
  petaDariSubmission,
  tulisSubmission,
} from "@/lib/satusehat.server";

/** Seluruh ID Observation yang sudah tersimpan pada submission. */
export function obsTersimpan(submission) {
  const dariPeta = (submission?.observation_peta || []).map((p) => teks(p?.id)).filter(Boolean);
  if (dariPeta.length) return dariPeta;
  return (submission?.observation_ids || []).map(teks).filter(Boolean);
}

function srTersimpan(submission) {
  const dariPeta = (submission?.servicerequest_peta || []).map((p) => teks(p?.id)).filter(Boolean);
  if (dariPeta.length) return dariPeta;
  return (submission?.servicerequest_ids || []).map(teks).filter(Boolean);
}

function specTersimpan(submission) {
  const ids = (submission?.specimen_ids || []).map(teks).filter(Boolean);
  if (ids.length) return ids;
  return [teks(submission?.specimen_id)].filter(Boolean);
}

function daftarObsTercatat(submission) {
  return (submission?.diagnosticreport_obs_ids || []).map(teks).filter(Boolean);
}

/** ID Observation yang tercantum pada `result` sebuah DiagnosticReport. */
function obsDariResult(resource) {
  return (Array.isArray(resource?.result) ? resource.result : [])
    .map((r) => teks(r?.reference))
    .map((ref) => ref.replace(/^Observation\//, ""))
    .filter(Boolean);
}

/** Saklar izin menulis ke Production. */
function bolehUbah(pengaturan) {
  return pengaturan.lingkungan !== "production" || pengaturan.izin_production;
}

/** Ringkasan kesiapan + JSON DiagnosticReport lengkap dengan id yang sama. */
export async function pratinjauPerbaruiDr(base44, { order_id }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  const drId = teks(submission?.diagnosticreport_id);
  const obsIds = obsTersimpan(submission);
  const tercatat = daftarObsTercatat(submission);
  const belumTercakup = obsIds.filter((id) => !tercatat.includes(id));
  const cekWaktu = teks(submission?.diagnosticreport_cek_waktu);
  // Tombol aktif bila cek terakhir menunjukkan ada Observation belum tercantum,
  // atau bila DiagnosticReport ini belum pernah dicek sama sekali.
  const perlu =
    !!drId &&
    obsIds.length > 0 &&
    (!cekWaktu || tercatat.length === 0 || belumTercakup.length > 0);
  const bolehKirim = perlu && bolehUbah(pengaturan);

  let resource = null;
  if (drId) {
    let orgId = "";
    try {
      orgId = kredensial(pengaturan.lingkungan).orgId;
    } catch {
      orgId = "";
    }
    const encId = teks(submission?.encounter_id) || null;
    const ctx = susunContext(d, pengaturan, { orgId: orgId || "ORG_ID" }, encId);
    resource = {
      ...bentukDiagnosticReport(ctx, encId, {
        status: "final",
        srRefs: srTersimpan(submission).map((id) => ({ reference: `ServiceRequest/${id}` })),
        obsRefs: obsIds.map((id) => ({ reference: `Observation/${id}` })),
        specRefs: specTersimpan(submission).map((id) => ({ reference: `Specimen/${id}` })),
      }),
      id: drId,
    };
  }

  return {
    order: { id: order.id, no_lab: order.no_lab, nama_pasien: order.nama_pasien },
    lingkungan: pengaturan.lingkungan,
    lingkungan_label: pengaturan.lingkungan_label,
    izin_production: pengaturan.izin_production,
    dr_id: drId,
    encounter_id: teks(submission?.encounter_id),
    jumlah_observation: obsIds.length,
    jumlah_tercatat: tercatat.length,
    belum_tercakup: belumTercakup.length,
    cek_waktu: cekWaktu,
    cek_status: teks(submission?.diagnosticreport_cek_status),
    perlu,
    boleh: bolehKirim,
    status: submission?.status || null,
    status_label: submission ? LABEL_STATUS_KIRIM[submission.status] || submission.status : null,
    resource,
    pesan: !submission
      ? "Order ini belum pernah dikirim ke SATUSEHAT."
      : !drId
        ? "DiagnosticReport belum ada — kirim lewat Kirim ke SATUSEHAT."
        : !obsIds.length
          ? "Belum ada Observation tersimpan untuk dimasukkan."
          : !bolehKirim && bolehUbah(pengaturan)
            ? "DiagnosticReport sudah mencakup seluruh Observation — cek ulang bila ragu."
            : !bolehKirim
              ? "Perubahan data di Production diblokir: saklar izin kirim data pasien ke Production masih mati."
              : "",
  };
}

/**
 * PUT /DiagnosticReport/{id} dengan seluruh Observation tersimpan, lalu hitung ulang
 * status. Setiap klik dicatat tepat satu kali ke SatusehatLog — berhasil maupun gagal
 * (OperationOutcome, batas laju, jaringan, atau exception).
 */
export async function perbaruiDiagnosticReport(base44, { order_id, konfirmasi }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const pengaturan = await bacaPengaturan(base44);
  let order = null;
  let submission = null;
  let kirimOk = false;
  let dicatat = false;

  const catat = async (status, httpStatus, pesan) => {
    if (dicatat) return;
    dicatat = true;
    await catatLog(base44, me, {
      order_id: order?.id || order_id,
      no_lab: order?.no_lab || "",
      lingkungan: pengaturan.lingkungan,
      resource: "DiagnosticReport",
      aksi: "perbarui",
      status,
      http_status: httpStatus || null,
      resource_id_satusehat: teks(submission?.diagnosticreport_id) || null,
      pesan_error: pesan || "",
    });
  };

  try {
    const d = await susunData(base44, order_id);
    if (!d.order) throw new Error("Order tidak ditemukan");
    order = d.order;
    submission = d.submission;
    const drId = teks(submission?.diagnosticreport_id);

    if (!submission) throw new Error("Order ini belum pernah dikirim ke SATUSEHAT.");
    if (!drId) {
      throw new Error("DiagnosticReport belum ada. Kirim lewat tombol Kirim ke SATUSEHAT.");
    }
    if (teks(konfirmasi) !== teks(order.no_lab)) {
      throw new Error(`Konfirmasi salah. Ketik ${order.no_lab} untuk melanjutkan.`);
    }
    if (!bolehUbah(pengaturan)) {
      throw new Error(
        "Perubahan data di Production diblokir: saklar izin kirim data pasien ke Production masih mati."
      );
    }

    const obsIds = obsTersimpan(submission);
    if (!obsIds.length) throw new Error("Belum ada Observation tersimpan untuk dimasukkan.");

    const encId = teks(submission.encounter_id) || null;
    const kred = kredensial(pengaturan.lingkungan);
    const { token } = await mintaToken(pengaturan, kred);
    const ctx = susunContext(d, pengaturan, kred, encId);
    const laporan = {
      ...bentukDiagnosticReport(ctx, encId, {
        status: "final",
        srRefs: srTersimpan(submission).map((id) => ({ reference: `ServiceRequest/${id}` })),
        obsRefs: obsIds.map((id) => ({ reference: `Observation/${id}` })),
        specRefs: specTersimpan(submission).map((id) => ({ reference: `Specimen/${id}` })),
      }),
      id: drId,
    };

    const r = await fhirKirim(pengaturan, token, "DiagnosticReport", laporan, drId);
    if (!r.ok) {
      const pesan = pesanFhir(r);
      await catat("gagal", r.status, pesan);
      await tulisSubmission(base44, me, submission, {
        pesan_error: `Perbarui DiagnosticReport gagal: ${pesan}`,
        versi: (submission.versi || 0) + 1,
      }).catch(() => {});
      return {
        ok: false,
        http_status: r.status,
        pesan,
        jumlah: obsIds.length,
        status: submission.status,
        status_label: LABEL_STATUS_KIRIM[submission.status] || submission.status,
      };
    }

    kirimOk = true;
    await catat("berhasil", r.status, "");

    // Status dihitung ulang dari data: seluruh ID ada dan DiagnosticReport mencakup
    // semua Observation.
    const peta = petaDariSubmission(submission, order);
    const hasilStatus = hitungStatusPengiriman({
      semuaKunci: kunciResource(d),
      peta,
      obsIds,
      drObsIds: obsIds,
    });
    const status = hasilStatus.status;
    const pesanError = hasilStatus.belum.length
      ? `${hasilStatus.belum.length} resource belum berhasil dikirim: ${hasilStatus.belum
          .slice(0, 6)
          .join(", ")}`
      : "";

    await tulisSubmission(base44, me, submission, {
      diagnosticreport_obs_ids: obsIds,
      diagnosticreport_cek_waktu: new Date().toISOString(),
      diagnosticreport_cek_status: "final",
      status,
      gagal_resources: hasilStatus.belum,
      pesan_error: pesanError,
      versi: (submission.versi || 0) + 1,
      waktu:
        status === "terkirim"
          ? new Date().toISOString()
          : teks(submission.waktu) || new Date().toISOString(),
    });

    return {
      ok: true,
      http_status: r.status,
      status,
      status_label: LABEL_STATUS_KIRIM[status],
      jumlah: obsIds.length,
      pesan:
        status === "terkirim"
          ? `DiagnosticReport ${drId} diperbarui dengan ${obsIds.length} Observation. Status pengiriman: terkirim.`
          : `DiagnosticReport ${drId} diperbarui dengan ${obsIds.length} Observation. ${pesanError}`,
    };
  } catch (err) {
    await catat("gagal", err?.http_status ?? null, err.message).catch(() => {});
    return {
      ok: kirimOk,
      http_status: err?.http_status ?? null,
      pesan: kirimOk
        ? `DiagnosticReport sudah diperbarui di SATUSEHAT, tetapi status lokal gagal disimpan: ${err.message}`
        : err.message,
    };
  }
}

/**
 * Cek langsung (GET saja) DiagnosticReport dan Encounter di SATUSEHAT, bandingkan
 * dengan Observation tersimpan, catat ke SatusehatLog (aksi "cek"), dan hitung ulang
 * status submission bila laporan sudah memuat seluruh Observation.
 */
export async function cekDiagnosticReport(base44, { order_id }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  const drId = teks(submission?.diagnosticreport_id);
  const encId = teks(submission?.encounter_id);
  const obsIds = obsTersimpan(submission);

  const hasil = {
    ok: false,
    order: { id: order.id, no_lab: order.no_lab, nama_pasien: order.nama_pasien },
    lingkungan: pengaturan.lingkungan,
    lingkungan_label: pengaturan.lingkungan_label,
    dr: null,
    encounter: null,
    jumlah_observation: obsIds.length,
    belum_tercantum: [],
    tidak_dikenal: [],
    semua_tercakup: false,
    status: submission?.status || null,
    status_label: submission ? LABEL_STATUS_KIRIM[submission.status] || submission.status : null,
    waktu_cek: new Date().toISOString(),
    pesan: "",
  };

  const catat = (status, httpStatus, pesan) =>
    catatLog(base44, me, {
      order_id: order.id,
      no_lab: order.no_lab,
      lingkungan: pengaturan.lingkungan,
      resource: "DiagnosticReport",
      aksi: "cek",
      status,
      http_status: httpStatus || null,
      resource_id_satusehat: drId || null,
      pesan_error: pesan || "",
    });

  try {
    if (!submission) throw new Error("Order ini belum pernah dikirim ke SATUSEHAT.");
    if (!drId) throw new Error("DiagnosticReport belum ada — belum ada yang bisa dicek.");

    const kred = kredensial(pengaturan.lingkungan);
    const { token } = await mintaToken(pengaturan, kred);

    const rDr = await fhirGet(pengaturan, token, `DiagnosticReport/${encodeURIComponent(drId)}`);
    if (!rDr.ok) {
      const pesan = pesanFhir(rDr);
      await catat("gagal", rDr.status, pesan);
      return { ...hasil, http_status: rDr.status, pesan };
    }

    const idDariResult = obsDariResult(rDr.data);
    hasil.dr = {
      id: teks(rDr.data?.id) || drId,
      status: teks(rDr.data?.status),
      issued: teks(rDr.data?.issued),
      jumlah_result: idDariResult.length,
      obs_ids: idDariResult,
      http_status: rDr.status,
    };

    // Encounter — kegagalan baca di sini tidak menggagalkan hasil cek DiagnosticReport.
    if (encId) {
      const rEnc = await fhirGet(pengaturan, token, `Encounter/${encodeURIComponent(encId)}`);
      hasil.encounter = rEnc.ok
        ? {
            id: encId,
            status: teks(rEnc.data?.status),
            mulai: teks(rEnc.data?.period?.start),
            selesai: teks(rEnc.data?.period?.end),
            http_status: rEnc.status,
          }
        : { id: encId, status: "", pesan: pesanFhir(rEnc), http_status: rEnc.status };
    }

    hasil.belum_tercantum = obsIds.filter((id) => !idDariResult.includes(id));
    hasil.tidak_dikenal = idDariResult.filter((id) => !obsIds.includes(id));
    hasil.semua_tercakup = obsIds.length > 0 && hasil.belum_tercantum.length === 0;

    const peta = petaDariSubmission(submission, order);
    const hasilStatus = hitungStatusPengiriman({
      semuaKunci: kunciResource(d),
      peta,
      obsIds,
      drObsIds: idDariResult,
    });

    const data = {
      diagnosticreport_cek_waktu: hasil.waktu_cek,
      diagnosticreport_cek_status: hasil.dr.status,
      diagnosticreport_obs_ids: idDariResult,
    };
    if (hasil.semua_tercakup) {
      data.status = hasilStatus.status;
      data.gagal_resources = hasilStatus.belum;
      data.pesan_error = hasilStatus.belum.length
        ? `${hasilStatus.belum.length} resource belum berhasil dikirim: ${hasilStatus.belum
            .slice(0, 6)
            .join(", ")}`
        : "";
      if (hasilStatus.status === "terkirim") data.waktu = hasil.waktu_cek;
      hasil.status = hasilStatus.status;
      hasil.status_label = LABEL_STATUS_KIRIM[hasilStatus.status] || hasilStatus.status;
    }
    await tulisSubmission(base44, me, submission, data);

    await catat("berhasil", rDr.status, "");

    return {
      ...hasil,
      ok: true,
      http_status: rDr.status,
      pesan: hasil.semua_tercakup
        ? hasilStatus.status === "terkirim"
          ? `DiagnosticReport memuat seluruh ${obsIds.length} Observation. Status pengiriman dihitung ulang: terkirim.`
          : `DiagnosticReport memuat seluruh ${obsIds.length} Observation, tetapi ${hasilStatus.belum.length} resource lain belum terkirim.`
        : `${hasil.belum_tercantum.length} dari ${obsIds.length} Observation belum tercantum di DiagnosticReport.`,
    };
  } catch (err) {
    await catat("gagal", err?.http_status ?? null, err.message).catch(() => {});
    return { ...hasil, http_status: err?.http_status ?? null, pesan: err.message };
  }
}