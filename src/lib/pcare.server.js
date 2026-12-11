// Bridging PCare (BPJS Kesehatan) — hanya berjalan di server.
// Kredensial dibaca dari Secrets; tidak pernah dikirim ke klien.
import { secrets } from "base44:runtime";
import { decompressFromEncodedURIComponent } from "@/lib/lzstring";
import { canCekPcare, canManagePcare } from "@/lib/roles";

const BASE_DEV = "https://apijkn-dev.bpjs-kesehatan.go.id/pcare-rest-dev";
const BASE_PROD = "https://new-apijkn.bpjs-kesehatan.go.id/pcare-rest";
const BASE_MODE = { development: BASE_DEV, production: BASE_PROD };
const MODE_TTL_MS = 5 * 60 * 1000;
let modeCache = { waktu: 0, nilai: "" };
const TIMEOUT_MS = 15000;
const CACHE_MS = 24 * 60 * 60 * 1000;

const NAMA = {
  consId: "PCARE_CONS_ID",
  secretKey: "PCARE_SECRET_KEY",
  userKey: "PCARE_USER_KEY",
  username: "PCARE_USERNAME",
  password: "PCARE_PASSWORD",
  kdAplikasi: "PCARE_KD_APLIKASI",
  baseUrl: "PCARE_BASE_URL",
};

function nilai(nama) {
  const v = secrets.get(nama);
  return v ? String(v).trim() : "";
}

function konfigurasi(mode) {
  // Mode dari Pengaturan menentukan server; secret PCARE_BASE_URL hanya dipakai bila mode kosong.
  const base = (BASE_MODE[mode] || nilai(NAMA.baseUrl) || BASE_DEV).replace(/\/+$/, "");
  return {
    cons_id: nilai(NAMA.consId),
    secret_key: nilai(NAMA.secretKey),
    user_key: nilai(NAMA.userKey),
    username: nilai(NAMA.username),
    password: nilai(NAMA.password),
    kd_aplikasi: nilai(NAMA.kdAplikasi) || "095",
    base_url: base,
  };
}

function modeDari(base) {
  return /pcare-rest-dev/i.test(base) ? "development" : "production";
}

function lengkap(cfg) {
  return Boolean(cfg.cons_id && cfg.secret_key && cfg.user_key && cfg.username && cfg.password);
}

function teks(v) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

/** Mode PCare dari Pengaturan (cache 5 menit); "" bila belum dipilih. */
async function muatMode(base44, paksa = false) {
  if (!paksa && modeCache.waktu && Date.now() - modeCache.waktu < MODE_TTL_MS) {
    return modeCache.nilai;
  }
  let mode = "";
  try {
    const res = await base44.asServiceRole.entities.Setting.filter(
      { kunci: "laboratorium" },
      { limit: 1 }
    );
    const rec = (res?.items || res || [])[0];
    const pilih = String(rec?.pcare_mode || "").trim();
    mode = BASE_MODE[pilih] ? pilih : "";
  } catch {
    mode = "";
  }
  modeCache = { waktu: Date.now(), nilai: mode };
  return mode;
}

/** Paksa baca ulang mode pada panggilan berikutnya (setelah Pengaturan diubah). */
export function lupakanModePcare() {
  modeCache = { waktu: 0, nilai: "" };
}

/** Ringkasan konfigurasi untuk kartu Pengaturan (tanpa nilai secret). */
export async function statusPcare(base44) {
  const mode = await muatMode(base44, true);
  const cfg = konfigurasi(mode);
  const terisi = {
    cons_id: Boolean(cfg.cons_id),
    secret_key: Boolean(cfg.secret_key),
    user_key: Boolean(cfg.user_key),
    username: Boolean(cfg.username),
    password: Boolean(cfg.password),
    kd_aplikasi: Boolean(nilai(NAMA.kdAplikasi)),
    base_url: Boolean(nilai(NAMA.baseUrl)),
  };
  return {
    mode: mode || modeDari(cfg.base_url),
    base_url: cfg.base_url,
    kd_aplikasi: cfg.kd_aplikasi,
    terisi,
    lengkap: lengkap(cfg),
  };
}

/** Referensi tindakan PCare: GET /tindakan/kdTkp/{kdTkp}/{start}/{limit} (admin). */
export async function daftarTindakanPcare(base44, { start = 0, limit = 50, kd_tkp = "" } = {}) {
  const me = await base44.auth.me();
  if (!canManagePcare(me)) {
    throw Object.assign(new Error("Hanya admin yang boleh mengambil referensi tindakan PCare."), {
      status: 403,
    });
  }

  const s = Math.max(0, Math.floor(Number(start) || 0));
  const l = Math.min(200, Math.max(1, Math.floor(Number(limit) || 50)));

  let tkp = teks(kd_tkp);
  if (!tkp) {
    const res = await base44.asServiceRole.entities.Setting.filter(
      { kunci: "laboratorium" },
      { limit: 1 }
    );
    const rec = (res?.items || res || [])[0];
    tkp = teks(rec?.kd_tkp_pcare) || "10";
  }

  const out = await pcareRequest(base44, {
    endpoint: `/tindakan/kdTkp/${encodeURIComponent(tkp)}/${s}/${l}`,
    method: "GET",
    ref: "referensi_tindakan",
    petugas: me.email || "",
  });

  const isi = Array.isArray(out.data) ? out.data : out.data?.list || out.data?.tindakan || [];
  const daftar = (Array.isArray(isi) ? isi : [])
    .map((r) => ({
      kd_tindakan: teks(r.kdTindakan ?? r.kd_tindakan ?? r.kode),
      nama: teks(r.nmTindakan ?? r.namaTindakan ?? r.nm_tindakan ?? r.nama),
      tarif: Number(r.tarif ?? r.biaya ?? 0) || 0,
    }))
    .filter((r) => r.kd_tindakan);

  return { ok: out.ok, message: out.message, kd_tkp: tkp, start: s, limit: l, daftar };
}

// ——— Kriptografi (Web Crypto, tersedia di Workers) ———

function bytesKeBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function base64KeBytes(teks64) {
  const s = atob(String(teks64).replace(/\s+/g, ""));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

function teksKeBytes(teks) {
  return new TextEncoder().encode(teks);
}

async function hmacBase64(pesan, kunci) {
  const key = await crypto.subtle.importKey(
    "raw",
    teksKeBytes(kunci),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, teksKeBytes(pesan));
  return bytesKeBase64(new Uint8Array(sig));
}

async function sha256Hex(teks) {
  const buf = await crypto.subtle.digest("SHA-256", teksKeBytes(teks));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Dekripsi field response PCare: AES-256-CBC + LZString + JSON. */
async function bukaRespons(payload, consId, secretKey, timestamp) {
  const kunciHex = await sha256Hex(`${consId}${secretKey}${timestamp}`);
  const bytes = teksKeBytes(kunciHex);
  const keyBytes = bytes.slice(0, 32);
  const iv = bytes.slice(0, 16);
  const cryptoKey = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, [
    "decrypt",
  ]);
  const polos = await crypto.subtle.decrypt(
    { name: "AES-CBC", iv },
    cryptoKey,
    base64KeBytes(payload)
  );
  const terkompresi = new TextDecoder().decode(polos);
  const json = decompressFromEncodedURIComponent(terkompresi);
  if (!json) throw new Error("Isi respons PCare kosong setelah dekompresi");
  return JSON.parse(json);
}

async function catatLog(base44, isi) {
  try {
    await base44.asServiceRole.entities.PcareLog.create({
      waktu: new Date().toISOString(),
      endpoint: isi.endpoint,
      method: isi.method,
      no_kartu: isi.no_kartu || "",
      ref: isi.ref || "",
      status: isi.ok ? "ok" : "gagal",
      kode: teks(isi.code).slice(0, 40),
      pesan: teks(isi.message).slice(0, 500),
      durasi_ms: isi.durasi_ms,
      petugas: isi.petugas || "",
      is_deleted: false,
    });
  } catch {
    // Log tidak boleh menggagalkan panggilan.
  }
}

/**
 * Panggilan PCare: menandatangani, memanggil, membuka respons, mencatat log.
 * @returns {{ ok: boolean, code: string, message: string, data: any }}
 */
export async function pcareRequest(
  base44,
  { endpoint, method = "GET", body = null, no_kartu = "", ref = "", petugas = "" }
) {
  const mode = await muatMode(base44);
  const cfg = konfigurasi(mode);
  const path = `/${String(endpoint || "").replace(/^\/+/, "")}`;
  const mulai = Date.now();

  if (!lengkap(cfg)) {
    const pesan = "Kredensial PCare belum lengkap di Secrets aplikasi.";
    await catatLog(base44, {
      endpoint: path,
      method,
      no_kartu,
      ref,
      ok: false,
      code: "config",
      message: pesan,
      durasi_ms: 0,
      petugas,
    });
    return { ok: false, code: "config", message: pesan, data: null };
  }

  const timestamp = String(Math.floor(mulai / 1000));
  const url = `${cfg.base_url}${path}`;

  try {
    const signature = await hmacBase64(`${cfg.cons_id}&${timestamp}`, cfg.secret_key);
    const otorisasi = `Basic ${bytesKeBase64(
      teksKeBytes(`${cfg.username}:${cfg.password}:${cfg.kd_aplikasi}`)
    )}`;

    const kontrol = new AbortController();
    const timer = setTimeout(() => kontrol.abort(), TIMEOUT_MS);
    let res;
    let teksRespons = "";
    try {
      res = await fetch(url, {
        method,
        body: body ? JSON.stringify(body) : undefined,
        headers: {
          "X-cons-id": cfg.cons_id,
          "X-timestamp": timestamp,
          "X-signature": signature,
          "X-authorization": otorisasi,
          user_key: cfg.user_key,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        signal: kontrol.signal,
      });
      teksRespons = await res.text();
    } finally {
      clearTimeout(timer);
    }

    let json = null;
    try {
      json = teksRespons ? JSON.parse(teksRespons) : null;
    } catch {
      json = null;
    }

    let code = "";
    let message = "";
    let data = null;
    let ok = false;

    if (!json) {
      code = String(res?.status || "");
      message = `Respons PCare tidak dapat dibaca (HTTP ${res?.status || "?"}).`;
    } else {
      const meta = json.metaData || {};
      code = teks(meta.code || meta.status || "");
      message = teks(meta.message || meta.msg || "");
      ok = code === "200";
      if (!ok && !message) message = "PCare menolak permintaan.";
      if (ok) {
        const isi = json.response;
        if (isi === null || isi === undefined || isi === "") {
          data = null;
        } else if (typeof isi === "object") {
          data = isi;
        } else {
          try {
            data = await bukaRespons(String(isi), cfg.cons_id, cfg.secret_key, timestamp);
          } catch (err) {
            ok = false;
            message = `Respons terenkripsi PCare gagal dibuka: ${err?.message || "kesalahan dekripsi"}`;
            data = null;
          }
        }
      }
    }

    await catatLog(base44, {
      endpoint: path,
      method,
      no_kartu,
      ref,
      ok,
      code,
      message,
      durasi_ms: Date.now() - mulai,
      petugas,
    });

    return { ok, code, message, data };
  } catch (err) {
    const putus = err?.name === "AbortError";
    const pesan = putus
      ? `Koneksi ke PCare melebihi ${TIMEOUT_MS / 1000} detik.`
      : `Gagal menghubungi PCare: ${err?.message || "kesalahan jaringan"}`;
    await catatLog(base44, {
      endpoint: path,
      method,
      no_kartu,
      ref,
      ok: false,
      code: "network",
      message: pesan,
      durasi_ms: Date.now() - mulai,
      petugas,
    });
    return { ok: false, code: "network", message: pesan, data: null };
  }
}

// ——— Pemetaan peserta ———

function normalTanggal(v) {
  const t = teks(v);
  if (!t) return "";
  let m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return "";
}

function normalJk(v) {
  const t = teks(v).toUpperCase();
  if (!t) return "";
  if (t === "L" || t.startsWith("LAKI") || t === "M" || t === "MALE") return "L";
  if (t === "P" || t.startsWith("PEREMPUAN") || t === "F" || t === "FEMALE") return "P";
  return "";
}

function objek(v) {
  return v && typeof v === "object" ? v : {};
}

/** Petakan respons peserta PCare; field yang tidak ada menjadi null. */
export function petakanPeserta(mentah, noKartu) {
  const sumber = objek(mentah);
  const d = objek(sumber.peserta || sumber);
  // Nama field mengikuti respons /peserta PCare (jnsPeserta, jnsKelas, kdProviderPst,
  // noKTP, pstProl, pstPrb) dengan cadangan untuk bentuk lama.
  const jenis = objek(d.jenisPeserta || d.jnsPeserta);
  const kelas = objek(d.kelasTanggungan || d.jnsKelas);
  const faskes = objek(d.provUmum || d.fktp || d.kdProviderPst);
  const jenisTeks = typeof d.jenisPeserta === "string" ? d.jenisPeserta : "";
  const kelasTeks =
    typeof d.kelasTanggungan === "string"
      ? d.kelasTanggungan
      : teks(d.kdKelas || d.kelas);

  const kodeFaskes = teks(faskes.kdProvider || faskes.kode || d.kdProvider);
  const namaFaskes = teks(faskes.nmProvider || faskes.nama || d.nmProvider);
  const ketAktif = teks(d.ketAktif || d.statusAktif || d.keteranganAktif);

  let aktif;
  if (d.aktif === true || d.aktif === "true" || d.aktif === 1 || d.aktif === "1") {
    aktif = true;
  } else if (d.aktif === false || d.aktif === "false" || d.aktif === 0 || d.aktif === "0") {
    aktif = false;
  } else if (ketAktif) {
    aktif = /AKTIF/i.test(ketAktif) && !/TIDAK\s*AKTIF/i.test(ketAktif);
  } else {
    aktif = false;
  }

  return {
    nama: teks(d.nama) || null,
    no_kartu: teks(d.noKartu) || teks(noKartu) || null,
    nik: teks(d.nik || d.noKTP) || null,
    jenis_kelamin: normalJk(d.sex || d.jenisKelamin || d.kdSex) || null,
    tgl_lahir: normalTanggal(d.tglLahir || d.tanggalLahir) || null,
    aktif,
    ket_aktif: ketAktif || null,
    jenis_peserta: teks(jenis.keterangan || jenis.nama || jenis.kode || jenisTeks) || null,
    kelas: teks(kelas.kelas || kelas.nama || kelas.kode || kelasTeks) || null,
    faskes_terdaftar: [kodeFaskes, namaFaskes].filter(Boolean).join(" — ") || null,
    faskes_kode: kodeFaskes || null,
    faskes_nama: namaFaskes || null,
    no_hp: teks(d.noHP || d.noHp || d.no_hp) || null,
    // Kepesertaan program: Prolanis (DM/HT) dan Program Rujuk Balik. Kosong bila bukan.
    prolanis: teks(typeof d.pstProl === "object" ? objek(d.pstProl).nama : d.pstProl) || "",
    prb: teks(typeof d.pstPrb === "object" ? objek(d.pstPrb).nama : d.pstPrb) || "",
    // Contoh respons /peserta/nik/{nik} tidak memuat pstProl/pstPrb; false → perlu cek no. kartu.
    program_terbaca: "pstProl" in d || "pstPrb" in d,
  };
}

// ——— Cek peserta ———

function wajibCek(me) {
  if (canCekPcare(me)) return;
  throw Object.assign(new Error("Peran Anda tidak berwenang memeriksa peserta BPJS."), {
    status: 403,
  });
}

function wajibAdmin(me) {
  if (canManagePcare(me)) return;
  throw Object.assign(new Error("Hanya admin yang boleh membuka log PCare."), { status: 403 });
}

async function bacaCache(svc, noKartu) {
  const res = await svc.entities.PcareCache.filter(
    { no_kartu: noKartu, is_deleted: { $ne: true } },
    { limit: 1 }
  );
  const rows = Array.isArray(res) ? res : res?.items || [];
  return rows[0] || null;
}

async function simpanCache(svc, noKartu, data) {
  const waktu = new Date().toISOString();
  const lama = await bacaCache(svc, noKartu);
  if (lama) {
    await svc.entities.PcareCache.update(lama.id, { data, waktu, is_deleted: false });
  } else {
    await svc.entities.PcareCache.create({ no_kartu: noKartu, data, waktu, is_deleted: false });
  }
}

/** Cek peserta BPJS berdasarkan 13 digit nomor kartu (cache 1 hari). */
export async function cekPesertaPcare(base44, { no_kartu, paksa }) {
  const me = await base44.auth.me();
  wajibCek(me);

  const noKartu = String(no_kartu || "").trim();
  if (!/^\d{13}$/.test(noKartu)) {
    return {
      ok: false,
      code: "invalid",
      message: "Nomor kartu BPJS harus 13 digit angka.",
      data: null,
      dari_cache: false,
      waktu: "",
    };
  }

  const svc = base44.asServiceRole;

  if (!paksa) {
    const cache = await bacaCache(svc, noKartu);
    const waktuCache = cache?.waktu ? new Date(cache.waktu).getTime() : 0;
    // Cache lama (sebelum data Prolanis/PRB dipetakan) dianggap kedaluwarsa.
    const segar = cache?.data && "prolanis" in cache.data;
    if (segar && waktuCache && Date.now() - waktuCache < CACHE_MS) {
      return {
        ok: true,
        code: "200",
        message: "Hasil cek tersimpan (kurang dari 1 hari).",
        data: cache.data,
        dari_cache: true,
        waktu: cache.waktu,
      };
    }
  }

  const res = await pcareRequest(base44, {
    endpoint: `/peserta/${noKartu}`,
    method: "GET",
    no_kartu: noKartu,
    ref: "cek_peserta",
    petugas: me?.email || "",
  });

  if (!res.ok) {
    return {
      ok: false,
      code: res.code,
      message: res.message || "Peserta tidak ditemukan.",
      data: null,
      dari_cache: false,
      waktu: "",
    };
  }

  const data = petakanPeserta(res.data, noKartu);
  const waktu = new Date().toISOString();
  await simpanCache(svc, noKartu, data).catch(() => {});

  return {
    ok: true,
    code: res.code,
    message: res.message,
    data,
    dari_cache: false,
    waktu,
  };
}

// Katalog WS PCare: GET /peserta/{jenisKartu}/{nomor}, jenisKartu = nik | noka.
function endpointPesertaNik(nik) {
  return `/peserta/nik/${nik}`;
}

/** Cek peserta BPJS berdasarkan NIK 16 digit (cache 1 hari, kunci `NIK:<nik>`). */
export async function cekPesertaPcareNik(base44, { nik, paksa }) {
  const me = await base44.auth.me();
  wajibCek(me);

  const nk = String(nik || "").replace(/\D/g, "");
  if (nk.length !== 16) {
    return {
      ok: false,
      code: "invalid",
      message: "NIK harus 16 digit angka.",
      data: null,
      dari_cache: false,
      waktu: "",
    };
  }

  const svc = base44.asServiceRole;
  const kunciCache = `NIK:${nk}`;

  if (!paksa) {
    const cache = await bacaCache(svc, kunciCache);
    const waktuCache = cache?.waktu ? new Date(cache.waktu).getTime() : 0;
    // Cache lama (sebelum data Prolanis/PRB dipetakan) dianggap kedaluwarsa.
    const segar = cache?.data && "prolanis" in cache.data;
    if (segar && waktuCache && Date.now() - waktuCache < CACHE_MS) {
      return {
        ok: true,
        code: "200",
        message: "Hasil cek tersimpan (kurang dari 1 hari).",
        data: cache.data,
        dari_cache: true,
        waktu: cache.waktu,
      };
    }
  }

  const res = await pcareRequest(base44, {
    endpoint: endpointPesertaNik(nk),
    method: "GET",
    no_kartu: nk,
    ref: "cek_peserta_nik",
    petugas: me?.email || "",
  });

  if (!res.ok) {
    return {
      ok: false,
      code: res.code,
      message: res.message || "Peserta tidak ditemukan.",
      data: null,
      dari_cache: false,
      waktu: "",
    };
  }

  const data = petakanPeserta(res.data, "");

  // Status Prolanis/PRB hanya pasti ada di GET /peserta/{noKartu}: lengkapi dari sana.
  if (!data.program_terbaca && /^\d{13}$/.test(String(data.no_kartu || ""))) {
    const kartu = await cekPesertaPcare(base44, { no_kartu: data.no_kartu }).catch(() => null);
    if (kartu?.ok && kartu.data) {
      data.prolanis = kartu.data.prolanis || "";
      data.prb = kartu.data.prb || "";
      data.program_terbaca = !!kartu.data.program_terbaca;
      if (!data.faskes_kode && kartu.data.faskes_kode) {
        data.faskes_kode = kartu.data.faskes_kode;
        data.faskes_nama = kartu.data.faskes_nama;
        data.faskes_terdaftar = kartu.data.faskes_terdaftar;
      }
    }
  }

  const waktu = new Date().toISOString();
  await simpanCache(svc, kunciCache, data).catch(() => {});

  return {
    ok: true,
    code: res.code,
    message: res.message,
    data,
    dari_cache: false,
    waktu,
  };
}

/** Daftar log panggilan PCare (admin), difilter tanggal & status. */
export async function daftarLogPcare(base44, { from, to, status } = {}) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const query = { is_deleted: { $ne: true } };
  if (from) query.waktu = { ...(query.waktu || {}), $gte: new Date(`${from}T00:00:00+07:00`).toISOString() };
  if (to) query.waktu = { ...(query.waktu || {}), $lte: new Date(`${to}T23:59:59+07:00`).toISOString() };
  if (status && status !== "all") query.status = status;

  const res = await base44.asServiceRole.entities.PcareLog.filter(query, {
    sort: "-waktu",
    limit: 500,
  });
  return Array.isArray(res) ? res : res?.items || [];
}