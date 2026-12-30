// Layanan integrasi WhatsApp Gateway (sidecar Rust berbasis oxidezap/whatsapp-rust).
// Kredensial WA_GATEWAY_SECRET hanya dibaca di server dan tidak pernah dikirim ke browser.
import { secrets } from "base44:runtime";
import { auditedWrite } from "@/lib/lab.server";
import { canLihatSkm, canSerahHasil, isAdmin } from "@/lib/roles";
import { buatPdfHasilWa } from "@/lib/whatsapp-pdf.server";
import {
  TEMPLATE_WA_SERAH_DEFAULT,
  TEMPLATE_WA_VALIDASI_DEFAULT,
  bolehAutoSerahWa,
  normalisasiNomorWa,
  samarkanNomorWa,
  susunPesanWa,
} from "@/lib/whatsapp";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function teks(v) {
  return String(v ?? "").trim();
}

function secret(nama) {
  const v = secrets.get(nama);
  return v ? String(v).trim() : "";
}

function wajibAdmin(me) {
  if (isAdmin(me)) return;
  throw Object.assign(new Error("Hanya admin yang boleh mengelola integrasi WhatsApp."), {
    status: 403,
  });
}

function konfigurasiGateway() {
  const url = (secret("WA_GATEWAY_URL") || "http://wa-gateway:8090").replace(/\/+$/, "");
  const key = secret("WA_GATEWAY_SECRET");
  return { url, key, siap: Boolean(url && key) };
}

export async function panggilGateway(path, { method = "GET", body = null, timeoutMs = 25000 } = {}) {
  const { url, key, siap } = konfigurasiGateway();
  if (!siap) {
    throw Object.assign(
      new Error("WA_GATEWAY_SECRET belum diisi di file .env server (lalu restart container)."),
      { status: 503 }
    );
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
    if (body !== null) headers["Content-Type"] = "application/json";
    const res = await fetch(`${url}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const raw = await res.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { detail: raw };
    }
    if (!res.ok) {
      throw Object.assign(new Error(data?.detail || `Gateway WhatsApp error (HTTP ${res.status})`), {
        status: res.status,
      });
    }
    return data;
  } catch (e) {
    if (e?.name === "AbortError") {
      throw Object.assign(new Error("Timeout menghubungi layanan WA Gateway."), { status: 504 });
    }
    if (e?.status) throw e;
    throw Object.assign(
      new Error("Layanan wa-gateway tidak terjangkau. Pastikan container wa-gateway berjalan."),
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function bacaSettingLab(svc) {
  return (
    daftar(
      await svc.entities.Setting.filter(
        { kunci: "laboratorium", is_deleted: { $ne: true } },
        { limit: 1 }
      ).catch(() => [])
    )[0] || null
  );
}

function normalisasiPengaturan(rec) {
  const domain = secret("DOMAIN");
  const defaultPublicUrl = domain ? `https://${domain}` : "";
  return {
    record_id: rec?.id || null,
    wa_aktif: rec?.wa_aktif === true,
    wa_auto_validasi: rec?.wa_auto_validasi === true,
    wa_auto_serah: rec?.wa_auto_serah === true,
    wa_kirim_pdf: rec?.wa_kirim_pdf !== false,
    wa_sertakan_skm: rec?.wa_sertakan_skm !== false,
    wa_auto_tandai_serah: rec?.wa_auto_tandai_serah === true,
    wa_public_url: teks(rec?.wa_public_url) || defaultPublicUrl,
    wa_template_validasi: teks(rec?.wa_template_validasi) || TEMPLATE_WA_VALIDASI_DEFAULT,
    wa_template_serah: teks(rec?.wa_template_serah) || TEMPLATE_WA_SERAH_DEFAULT,
    nama_lab:
      teks(rec?.nama_laboratorium) ||
      teks(rec?.kop_3) ||
      "UPTD Laboratorium Kesehatan Kabupaten Purwakarta",
  };
}

export async function catatLogWa(svc, payload) {
  return svc.entities.WhatsappLog.create({
    waktu: new Date().toISOString(),
    order_id: payload.order_id || "",
    no_lab: payload.no_lab || "",
    jenis: payload.jenis || "manual",
    pemicu: payload.pemicu || "manual",
    tujuan_samar: samarkanNomorWa(payload.phone || ""),
    lampiran_pdf: Boolean(payload.lampiran_pdf),
    status: payload.status || "gagal",
    message_id: payload.message_id || "",
    pesan_galat: teks(payload.pesan_galat).slice(0, 400),
    pengirim_email: payload.pengirim_email || "",
  }).catch(() => null);
}

/** Muat status koneksi wa-gateway (QR/pair code), pengaturan WA, dan log terbaru. */
export async function muatPengaturanWa(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const svc = base44.asServiceRole;
  const cfg = konfigurasiGateway();
  const [rec, logs] = await Promise.all([
    bacaSettingLab(svc),
    svc.entities.WhatsappLog.filter(
      { is_deleted: { $ne: true } },
      { sort: "-waktu", limit: 40 }
    )
      .then(daftar)
      .catch(() => []),
  ]);

  let gateway = {
    status: cfg.siap ? "offline" : "belum_konfigurasi",
    connected: false,
    qr_code: null,
    qr_expires_at: null,
    pair_code: null,
    pair_expires_at: null,
    connected_jid: null,
    last_error: cfg.siap ? null : "WA_GATEWAY_SECRET belum diisi di .env server.",
  };

  if (cfg.siap) {
    try {
      gateway = await panggilGateway("/status", { timeoutMs: 6000 });
    } catch (e) {
      gateway.last_error = e?.message || "Gateway tidak merespons.";
    }
  }

  return {
    pengaturan: normalisasiPengaturan(rec),
    env_siap: cfg.siap,
    gateway,
    logs,
  };
}

/** Simpan pengaturan otomatisasi & template WhatsApp di entity Setting. */
export async function simpanPengaturanWa(base44, data) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const svc = base44.asServiceRole;
  const rec = await bacaSettingLab(svc);
  const patch = {
    wa_aktif: Boolean(data.wa_aktif),
    wa_auto_validasi: Boolean(data.wa_auto_validasi),
    wa_auto_serah: Boolean(data.wa_auto_serah),
    wa_kirim_pdf: Boolean(data.wa_kirim_pdf),
    wa_sertakan_skm: Boolean(data.wa_sertakan_skm),
    wa_auto_tandai_serah: Boolean(data.wa_auto_tandai_serah),
    wa_public_url: teks(data.wa_public_url).replace(/\/+$/, ""),
    wa_template_validasi: teks(data.wa_template_validasi) || TEMPLATE_WA_VALIDASI_DEFAULT,
    wa_template_serah: teks(data.wa_template_serah) || TEMPLATE_WA_SERAH_DEFAULT,
  };

  if (rec?.id) {
    await auditedWrite(base44, {
      tabel: "Setting",
      aksi: "update",
      id: rec.id,
      me,
      data: patch,
    });
  } else {
    await auditedWrite(base44, {
      tabel: "Setting",
      aksi: "create",
      me,
      data: { kunci: "laboratorium", ...patch },
    });
  }

  return { ok: true };
}

/** Minta kode pairing 8 karakter berbasis nomor HP dari whatsapp-rust. */
export async function mintaPairCodeWa(base44, { phone_number }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const nomor = normalisasiNomorWa(phone_number);
  if (!nomor) throw new Error("Nomor HP WhatsApp tidak valid (contoh: 0812xxxxxxxx atau 62812xxxxxxxx).");
  return panggilGateway("/pair-code", { method: "POST", body: { phone_number: nomor } });
}

/** Putuskan sesi WhatsApp saat ini agar dapat dipindai ulang dengan perangkat lain. */
export async function keluarWa(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);
  return panggilGateway("/logout", { method: "POST", body: {} });
}

/** Kirim pesan teks uji coba ke nomor tujuan. */
export async function tesKirimWa(base44, { phone, text }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const nomor = normalisasiNomorWa(phone);
  if (!nomor) throw new Error("Nomor tujuan tidak valid.");
  const pesan = teks(text) || "Uji koneksi WhatsApp Gateway LIS Labkes Purwakarta berhasil.";
  const svc = base44.asServiceRole;

  try {
    const res = await panggilGateway("/send-text", {
      method: "POST",
      body: { phone: nomor, text: pesan },
    });
    await catatLogWa(svc, {
      jenis: "tes",
      pemicu: "manual",
      phone: nomor,
      lampiran_pdf: false,
      status: "terkirim",
      message_id: res.message_id || "",
      pengirim_email: me.email,
    });
    return { ok: true, message_id: res.message_id || "" };
  } catch (e) {
    await catatLogWa(svc, {
      jenis: "tes",
      pemicu: "manual",
      phone: nomor,
      lampiran_pdf: false,
      status: "gagal",
      pesan_galat: e?.message || "Gagal kirim tes",
      pengirim_email: me.email,
    });
    throw e;
  }
}

/** Daftar log pengiriman WA terbaru. */
export async function daftarLogWa(base44, { limit = 60 } = {}) {
  const me = await base44.auth.me();
  if (!(isAdmin(me) || canSerahHasil(me) || canLihatSkm(me))) {
    throw Object.assign(new Error("Anda tidak berwenang melihat log WhatsApp."), { status: 403 });
  }
  return daftar(
    await base44.asServiceRole.entities.WhatsappLog.filter(
      { is_deleted: { $ne: true } },
      { sort: "-waktu", limit: Math.min(Math.max(Number(limit) || 60, 1), 200) }
    )
  );
}

/**
 * Kirim notifikasi + lampiran PDF Hasil Lab (opsional) ke pasien via WA Gateway.
 * Dapat dipanggil manual dari tombol Serah Hasil / Detail Order maupun otomatis dari server.
 */
export async function kirimHasilWa(
  base44,
  { order_id, jenis = "manual", pemicu = "manual", phone_override = "", lampiran_pdf }
) {
  const me = await base44.auth.me();
  if (pemicu === "manual" && !(isAdmin(me) || canSerahHasil(me) || me?.lab_role === "validator")) {
    throw Object.assign(new Error("Anda tidak berwenang mengirim hasil via WhatsApp."), {
      status: 403,
    });
  }

  const svc = base44.asServiceRole;
  const [order, rec] = await Promise.all([
    svc.entities.Order.get(order_id),
    bacaSettingLab(svc),
  ]);
  if (!order || order.is_deleted) throw new Error("Order tidak ditemukan.");

  const cfg = normalisasiPengaturan(rec);
  const patient = order.patient_id
    ? await svc.entities.Patient.get(order.patient_id).catch(() => null)
    : null;
  const nomor = normalisasiNomorWa(phone_override || patient?.no_hp || "");
  if (!nomor) {
    throw new Error("Nomor HP/WhatsApp pasien belum tercatat pada data pasien.");
  }

  const pakaiPdf = lampiran_pdf !== undefined ? Boolean(lampiran_pdf) : cfg.wa_kirim_pdf;
  let pdfData = null;
  if (pakaiPdf) {
    pdfData = await buatPdfHasilWa(base44, {
      order_id: order.id,
      me,
      publicBaseUrl: cfg.wa_public_url,
    });
  }

  let urlSkm = "";
  if (
    ["hasil_valid", "serah_hasil", "manual"].includes(jenis) &&
    cfg.wa_sertakan_skm &&
    cfg.wa_public_url
  ) {
    let tokenSkm = teks(order.token_skm);
    if (!tokenSkm) {
      tokenSkm = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      await svc.entities.Order.update(order.id, { token_skm: tokenSkm }).catch(() => {});
    }
    urlSkm = `${cfg.wa_public_url}/skm?k=${encodeURIComponent(tokenSkm)}&s=wa`;
  }

  const urlVerifikasi = pdfData?.url_verifikasi || "";
  const template =
    jenis === "hasil_valid" ? cfg.wa_template_validasi : cfg.wa_template_serah;
  const caption = susunPesanWa(template, {
    nama: order.nama_pasien || "Pasien",
    no_lab: order.no_lab || "",
    nama_lab: cfg.nama_lab,
    url_verifikasi: urlVerifikasi,
    baris_verifikasi: urlVerifikasi ? `Verifikasi hasil: ${urlVerifikasi}` : "",
    url_skm: urlSkm,
    baris_skm: urlSkm
      ? `Mohon bantuannya mengisi Survei Kepuasan Masyarakat (±30 detik): ${urlSkm}`
      : "",
  });

  try {
    const res = pdfData
      ? await panggilGateway("/send-document", {
          method: "POST",
          timeoutMs: 45000,
          body: {
            phone: nomor,
            filename: pdfData.filename,
            mimetype: "application/pdf",
            caption,
            data_base64: pdfData.base64,
          },
        })
      : await panggilGateway("/send-text", {
          method: "POST",
          body: { phone: nomor, text: caption },
        });

    await catatLogWa(svc, {
      order_id: order.id,
      no_lab: order.no_lab,
      jenis,
      pemicu,
      phone: nomor,
      lampiran_pdf: Boolean(pdfData),
      status: "terkirim",
      message_id: res.message_id || "",
      pengirim_email: me?.email || "",
    });

    let autoSerah = false;
    if (bolehAutoSerahWa({ jenis, cfg, lampiranPdf: Boolean(pdfData), order })) {
      try {
        const sudahSerah = daftar(
          await svc.entities.Handover.filter(
            { order_id: order.id, is_deleted: { $ne: true } },
            { limit: 1 }
          )
        );
        if (!sudahSerah.length) {
          const now = new Date().toISOString();
          await auditedWrite(base44, {
            tabel: "Handover",
            aksi: "create",
            me,
            data: {
              order_id: order.id,
              no_lab: order.no_lab,
              diserahkan_ke: order.nama_pasien || "Pasien",
              hubungan: "pasien_sendiri",
              identitas_dicek: ["nama", "no_registrasi"],
              media: "whatsapp",
              identitas_penerima: "",
              penyerah_email: me?.email || "sistem@wa-gateway",
              waktu_serah: now,
              catatan: `Otomatis via WhatsApp Gateway ke ${samarkanNomorWa(nomor)} saat hasil selesai divalidasi.`,
            },
          });
          await auditedWrite(base44, {
            tabel: "Order",
            aksi: "update",
            id: order.id,
            me,
            data: { status: "diserahkan" },
            alur_spesimen: true,
          });
          autoSerah = true;
        }
      } catch {
        // Jangan gagalkan status pengiriman WA bila pencatatan serah otomatis gagal.
      }
    }

    return {
      ok: true,
      dikirim: true,
      message_id: res.message_id || "",
      lampiran_pdf: Boolean(pdfData),
      tujuan_samar: samarkanNomorWa(nomor),
      auto_serah: autoSerah,
    };
  } catch (e) {
    await catatLogWa(svc, {
      order_id: order.id,
      no_lab: order.no_lab,
      jenis,
      pemicu,
      phone: nomor,
      lampiran_pdf: Boolean(pdfData),
      status: "gagal",
      pesan_galat: e?.message || "Gagal mengirim WhatsApp",
      pengirim_email: me?.email || "",
    });
    throw e;
  }
}

/**
 * Pemicu aman pengiriman otomatis saat status order berubah (`hasil_valid` atau `serah_hasil`).
 * Tidak pernah melempar galat ke pemanggil agar proses validasi/serah hasil tetap berhasil
 * walaupun layanan WA Gateway sedang offline atau belum dipindai QR.
 */
export async function picuWaOtomatisOrder(
  base44,
  { order_id, event, phone_override = "", paksa_kirim = false }
) {
  try {
    const gw = konfigurasiGateway();
    if (!gw.siap) return { dikirim: false, alasan: "gateway_belum_konfigurasi" };

    const svc = base44.asServiceRole;
    const cfg = normalisasiPengaturan(await bacaSettingLab(svc));
    if (!paksa_kirim) {
      if (!cfg.wa_aktif) return { dikirim: false, alasan: "wa_nonaktif" };
      if (event === "hasil_valid" && !cfg.wa_auto_validasi) {
        return { dikirim: false, alasan: "auto_validasi_mati" };
      }
      if (event === "serah_hasil" && !cfg.wa_auto_serah) {
        return { dikirim: false, alasan: "auto_serah_mati" };
      }
    }

    // Cegah pengiriman ganda untuk event yang sama pada satu order.
    if (!paksa_kirim) {
      const sudah = daftar(
        await svc.entities.WhatsappLog.filter(
          { order_id, jenis: event, status: "terkirim", is_deleted: { $ne: true } },
          { limit: 1 }
        ).catch(() => [])
      );
      if (sudah.length) return { dikirim: false, alasan: "sudah_terkirim" };
    }

    return await kirimHasilWa(base44, {
      order_id,
      jenis: event,
      pemicu: paksa_kirim ? "manual" : "otomatis",
      phone_override,
    });
  } catch (e) {
    return {
      dikirim: false,
      alasan: "gagal",
      pesan: e?.message || "Gagal mengirim notifikasi WhatsApp",
    };
  }
}
