// Pintu akses WA Gateway untuk aplikasi lain milik lab (e-Labkes Lingkungan di Base44).
// Bentuk permintaan mengikuti API OpenWA, sehingga aplikasi pengirim cukup mengisi tiga secret:
//   OPENWA_BASE_URL = https://<DOMAIN>/api/wa-eksternal, OPENWA_API_KEY = WA_EKSTERNAL_KEY,
//   OPENWA_SESSION_ID = elabkes-lingkungan
// Kunci ini hanya bisa mengirim pesan: tidak bisa melihat status/QR, memutus nomor, atau membaca data LIS.
import crypto from "node:crypto";
import { secrets } from "base44:runtime";
import { createServerClient } from "lis-platform/core";
import { catatLogWa, panggilGateway } from "@/lib/whatsapp.server";
import { normalisasiNomorWa } from "@/lib/whatsapp";

/** Sesi (aplikasi pengirim) yang dikenal → nama yang dicatat di log. */
const PENGIRIM = { "elabkes-lingkungan": "e-Labkes Lingkungan" };

const MAKS_TEKS = 4096;
const MAKS_PDF_BYTE = 10 * 1024 * 1024;
const MAKS_BODY_BYTE = Math.ceil((MAKS_PDF_BYTE * 4) / 3) + 16 * 1024;
const MAKS_ANTREAN = 10;
const JEDA_MS = 2000;
// e-Labkes berhenti menunggu setelah 60 detik. Pesan yang belum sempat dikirim sampai batas ini dibatalkan,
// supaya tidak terkirim diam-diam setelah pengirimnya mencatat "gagal" lalu mengirim ulang.
const MAKS_TUNGGU_MS = 20000;
const BATAS_TOTAL_MS = 55000;

function galat(pesan, status) {
  return Object.assign(new Error(pesan), { status });
}

/** Periksa header X-API-Key terhadap WA_EKSTERNAL_KEY dan kembalikan nama aplikasi pengirim. */
function periksaPengirim(request, sessionId) {
  const kunci = String(secrets.get("WA_EKSTERNAL_KEY") || "").trim();
  if (!kunci) throw galat("Akses WA untuk aplikasi lain belum diaktifkan di server LIS.", 404);
  if (kunci.length < 32) throw galat("WA_EKSTERNAL_KEY di server LIS minimal 32 karakter.", 503);
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  const diberikan = (request.headers.get("x-api-key") || "").trim();
  if (!diberikan || !crypto.timingSafeEqual(digest(diberikan), digest(kunci))) {
    throw galat("API key tidak valid.", 401);
  }
  if (!Object.hasOwn(PENGIRIM, sessionId)) throw galat("Session tidak dikenal.", 404);
  return PENGIRIM[sessionId];
}

/** Baca body JSON tanpa pernah menampung lebih dari batas, walau Content-Length tidak dikirim. */
async function bacaJson(request) {
  const terlaluBesar = () => galat("Lampiran terlalu besar (maksimal 10 MB).", 413);
  if (Number(request.headers.get("content-length") || 0) > MAKS_BODY_BYTE) throw terlaluBesar();
  const potongan = [];
  let total = 0;
  for await (const p of request.body || []) {
    total += p.byteLength;
    if (total > MAKS_BODY_BYTE) throw terlaluBesar();
    potongan.push(p);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(potongan).toString("utf8"));
  } catch {
    throw galat("Isi permintaan bukan JSON.", 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw galat("Isi permintaan harus objek JSON.", 400);
  }
  return data;
}

/** Ubah chatId OpenWA ("62812...@c.us") menjadi nomor; grup dan siaran ditolak. */
function nomorDariChatId(chatId) {
  const m = /^\+?(\d{9,16})(?:@c\.us)?$/.exec(String(chatId || "").trim());
  const nomor = m ? normalisasiNomorWa(m[1]) : "";
  if (!nomor) throw galat("chatId tidak valid (contoh: 62812xxxxxxxx@c.us).", 400);
  return nomor;
}

function susunKiriman(jenis, data) {
  const phone = nomorDariChatId(data.chatId);
  if (jenis === "send-text") {
    const text = String(data.text || "").trim();
    if (!text) throw galat("Isi pesan tidak boleh kosong.", 400);
    if (text.length > MAKS_TEKS) throw galat(`Isi pesan maksimal ${MAKS_TEKS} karakter.`, 400);
    return { phone, pdf: false, body: { phone, text } };
  }
  const base64 = String(data.base64 || "").replace(/^data:[^,]*,/, "");
  // "JVBERi0" = "%PDF-": hanya PDF yang boleh dilampirkan.
  if (!base64.startsWith("JVBERi0")) throw galat("Lampiran harus berupa PDF.", 400);
  const nama = String(data.filename || "LHU.pdf")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, " ")
    .trim()
    .slice(0, 120);
  return {
    phone,
    pdf: true,
    body: {
      phone,
      filename: /\.pdf$/i.test(nama) ? nama : `${nama || "LHU"}.pdf`,
      mimetype: "application/pdf",
      caption: String(data.caption || "").slice(0, 1024),
      data_base64: base64,
    },
  };
}

// Antrean di memori: satu kiriman pada satu waktu, dengan jeda, agar VPS ringan dan nomor WA aman.
let ekor = Promise.resolve();
let jumlahAntre = 0;

function antrekan(tugas) {
  const masuk = Date.now();
  const hasil = ekor.then(() => {
    const tunggu = Date.now() - masuk;
    if (tunggu > MAKS_TUNGGU_MS) {
      throw galat("Antrean WA sedang penuh; pesan tidak dikirim. Coba lagi sebentar lagi.", 503);
    }
    return tugas(BATAS_TOTAL_MS - tunggu);
  });
  ekor = hasil.then(
    () => new Promise((r) => setTimeout(r, JEDA_MS)),
    (e) => (e?.status === 503 ? undefined : new Promise((r) => setTimeout(r, JEDA_MS)))
  );
  return hasil;
}

/** Proses satu permintaan kirim dari aplikasi lain. `jenis`: "send-text" | "send-document". */
export async function kirimWaEksternal(request, { sessionId, jenis }) {
  const pengirim = periksaPengirim(request, sessionId);
  if (jenis !== "send-text" && jenis !== "send-document") throw galat("Tidak ditemukan.", 404);
  if (jumlahAntre >= MAKS_ANTREAN) {
    throw galat("Antrean WA sedang penuh; pesan tidak dikirim. Coba lagi sebentar lagi.", 503);
  }

  jumlahAntre += 1;
  try {
    const kiriman = susunKiriman(jenis, await bacaJson(request));
    const svc = createServerClient({ user: null }).asServiceRole;
    const log = {
      jenis: "eksternal",
      pemicu: "otomatis",
      phone: kiriman.phone,
      lampiran_pdf: kiriman.pdf,
      pengirim_email: pengirim,
    };
    try {
      const res = await antrekan((timeoutMs) =>
        panggilGateway(`/${jenis}`, { method: "POST", body: kiriman.body, timeoutMs })
      );
      await catatLogWa(svc, { ...log, status: "terkirim", message_id: res.message_id || "" });
      return { success: true, messageId: res.message_id || "" };
    } catch (e) {
      await catatLogWa(svc, { ...log, status: "gagal", pesan_galat: e?.message });
      throw e;
    }
  } finally {
    jumlahAntre -= 1;
  }
}
