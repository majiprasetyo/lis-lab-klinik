// Lapisan dasar SATUSEHAT: kredensial server, token, pemanggilan FHIR, dan log.
// Kredensial hanya dibaca dari Secrets — tidak pernah ke browser, log, atau entity.
import { secrets } from "base44:runtime";
import { auditedWrite } from "@/lib/lab.server";
import { BAWAAN_SATUSEHAT as BAWAAN_URL, LABEL_LINGKUNGAN as LABEL } from "@/lib/satusehat";

const SECRET = {
  sandbox: {
    clientId: "SATUSEHAT_STG_CLIENT_ID",
    clientSecret: "SATUSEHAT_STG_CLIENT_SECRET",
    orgId: "SATUSEHAT_STG_ORG_ID",
  },
  production: {
    clientId: "SATUSEHAT_PROD_CLIENT_ID",
    clientSecret: "SATUSEHAT_PROD_CLIENT_SECRET",
    orgId: "SATUSEHAT_PROD_ORG_ID",
  },
};

const cacheToken = new Map();

export function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

export function teks(v) {
  return String(v ?? "").trim();
}

function tanpaGarisMiring(url) {
  return teks(url).replace(/\/+$/, "");
}

export function wajibAdmin(me) {
  if (me?.role === "admin" || me?.lab_role === "admin") return;
  throw Object.assign(new Error("Hanya admin yang boleh mengakses integrasi SATUSEHAT"), {
    status: 403,
  });
}

function nilaiSecret(nama) {
  const v = secrets.get(nama);
  return v ? String(v) : "";
}

/** Ringkasan ada/tidaknya kredensial tiap lingkungan (tanpa nilainya). */
export function statusKredensial() {
  const hasil = {};
  Object.keys(SECRET).forEach((lingkungan) => {
    const s = SECRET[lingkungan];
    hasil[lingkungan] = {
      client_id: !!nilaiSecret(s.clientId),
      client_secret: !!nilaiSecret(s.clientSecret),
      org_id: !!nilaiSecret(s.orgId),
    };
  });
  return hasil;
}

export async function bacaPengaturan(base44) {
  const svc = base44.asServiceRole;
  const rec =
    daftar(
      await svc.entities.Setting.filter(
        { kunci: "laboratorium", is_deleted: { $ne: true } },
        { limit: 1 }
      )
    )[0] || null;
  const lingkungan = rec?.satusehat_lingkungan === "production" ? "production" : "sandbox";
  return {
    record_id: rec?.id || null,
    lingkungan,
    lingkungan_label: LABEL[lingkungan],
    auth_url: teks(rec?.satusehat_auth_url) || BAWAAN_URL[lingkungan].auth_url,
    fhir_url: teks(rec?.satusehat_fhir_url) || BAWAAN_URL[lingkungan].fhir_url,
    location_id: teks(rec?.satusehat_location_id),
    location_nama: teks(rec?.satusehat_location_nama),
    izin_production: rec?.satusehat_izin_production === true,
    auto_validasi: rec?.satusehat_auto_validasi === true,
  };
}

export function kredensial(lingkungan) {
  const s = SECRET[lingkungan];
  const clientId = nilaiSecret(s.clientId);
  const clientSecret = nilaiSecret(s.clientSecret);
  const orgId = nilaiSecret(s.orgId);
  const label = LABEL[lingkungan];
  if (!clientId || !clientSecret) {
    throw new Error(
      `Kredensial ${label} belum diisi. Lengkapi ${s.clientId} dan ${s.clientSecret} di file .env server (lalu restart aplikasi).`
    );
  }
  if (!orgId) {
    throw new Error(`ID organisasi ${label} belum diisi. Lengkapi ${s.orgId} di file .env server (lalu restart aplikasi).`);
  }
  return { clientId, clientSecret, orgId };
}

export async function mintaToken(pengaturan, kred) {
  const kunci = `${pengaturan.lingkungan}|${pengaturan.auth_url}`;
  const ada = cacheToken.get(kunci);
  if (ada && ada.expiresAt > Date.now() + 30000) return { token: ada.token, dariCache: true };

  const res = await fetch(
    `${tanpaGarisMiring(pengaturan.auth_url)}/accesstoken?grant_type=client_credentials`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        client_id: kred.clientId,
        client_secret: kred.clientSecret,
      }).toString(),
    }
  );
  const teksRespons = await res.text();
  let data = {};
  try {
    data = teksRespons ? JSON.parse(teksRespons) : {};
  } catch {
    data = {};
  }
  if (!res.ok || !data.access_token) {
    const detail =
      data?.error_description || data?.error || teksRespons.slice(0, 240) || "tanpa keterangan";
    throw Object.assign(
      new Error(
        res.status === 401
          ? `Autentikasi ditolak (401). Periksa client ID dan secret. ${detail}`
          : `Permintaan token gagal (${res.status}): ${detail}`
      ),
      { http_status: res.status }
    );
  }
  const umur = (Number(data.expires_in) || 3600) * 1000;
  cacheToken.set(kunci, { token: data.access_token, expiresAt: Date.now() + umur });
  return { token: data.access_token, dariCache: false };
}

/**
 * Buang nilai null/undefined serta array/objek kosong secara rekursif agar body
 * JSON hanya memuat elemen yang benar-benar diisi.
 */
export function bersihkan(nilai) {
  if (Array.isArray(nilai)) {
    return nilai
      .map((v) => bersihkan(v))
      .filter((v) => v !== undefined && v !== null);
  }
  if (nilai && typeof nilai === "object") {
    const hasil = {};
    Object.entries(nilai).forEach(([k, v]) => {
      const isi = bersihkan(v);
      if (isi === undefined || isi === null) return;
      // Quantity tanpa satuan tidak boleh membawa unit/system/code berisi string kosong.
      if (isi === "" && ["unit", "system", "code"].includes(k)) return;
      if (Array.isArray(isi) && isi.length === 0) return;
      if (!Array.isArray(isi) && typeof isi === "object" && !Object.keys(isi).length) return;
      hasil[k] = isi;
    });
    return hasil;
  }
  return nilai === null ? undefined : nilai;
}

/** Satu issue OperationOutcome: code, details.text, diagnostics, expression. */
function rincianIssue(i) {
  const expression = (Array.isArray(i?.expression) ? i.expression : [])
    .map((e) => teks(e))
    .filter(Boolean)
    .join(", ");
  return [
    teks(i?.code) ? `[${teks(i.code)}]` : "",
    teks(i?.details?.text),
    teks(i?.diagnostics) ? `diagnostics: ${teks(i.diagnostics)}` : "",
    expression ? `expression: ${expression}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function pesanFhir(r) {
  const issues = Array.isArray(r.data?.issue) ? r.data.issue : [];
  const rincian = issues.map(rincianIssue).filter(Boolean);
  const diag = rincian.join(" ; ") || (r.teks || "").slice(0, 300) || "tanpa keterangan";
  if (r.status === 401) return `Token ditolak (401): ${diag}`;
  if (r.status === 403) return `Akses ditolak (403): ${diag}`;
  if (r.status === 404) return `Resource tidak ditemukan (404) — periksa ID: ${diag}`;
  return `Permintaan gagal (${r.status}): ${diag}`;
}

async function bacaJson(res) {
  const t = await res.text();
  let data = null;
  try {
    data = t ? JSON.parse(t) : null;
  } catch {
    data = null;
  }
  return { data, teks: t };
}

export async function fhirGet(pengaturan, token, path) {
  const res = await fetch(`${tanpaGarisMiring(pengaturan.fhir_url)}/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/fhir+json" },
  });
  const { data, teks: t } = await bacaJson(res);
  return { ok: res.ok, status: res.status, data, teks: t };
}

/** POST (tanpa id) atau PUT (dengan id) satu resource FHIR. */
export async function fhirKirim(pengaturan, token, resourceType, resource, idSatusehat) {
  const url = `${tanpaGarisMiring(pengaturan.fhir_url)}/${resourceType}${
    idSatusehat ? `/${encodeURIComponent(idSatusehat)}` : ""
  }`;
  const res = await fetch(url, {
    method: idSatusehat ? "PUT" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/fhir+json",
    },
    body: JSON.stringify(bersihkan(resource)),
  });
  const { data, teks: t } = await bacaJson(res);
  return { ok: res.ok, status: res.status, data, teks: t };
}

const JEDA_ULANG = [700, 1600, 3200];

/** Ulangi penulisan yang kena batas laju Base44 (429) dengan jeda bertahap. */
export async function denganUlang(kerja, coba = JEDA_ULANG.length) {
  for (let i = 0; ; i += 1) {
    try {
      return await kerja();
    } catch (err) {
      const kena =
        err?.status === 429 || /rate limit|too many requests|\b429\b/i.test(teks(err?.message));
      if (!kena || i >= coba) throw err;
      await new Promise((r) => setTimeout(r, JEDA_ULANG[Math.min(i, JEDA_ULANG.length - 1)]));
    }
  }
}

export async function catatLog(base44, me, isi) {
  await denganUlang(() =>
    auditedWrite(base44, {
      tabel: "SatusehatLog",
      aksi: "create",
      me,
      data: { ...isi, waktu: new Date().toISOString(), petugas_email: me?.email || "" },
    })
  );
}

/** Catat satu percobaan kirim/ubah resource beserta ringkasan error. */
export async function catatKirim(
  base44,
  me,
  { pengaturan, order, resourceType, hasil, id, aksi = "kirim" }
) {
  await catatLog(base44, me, {
    order_id: order?.id || "",
    no_lab: order?.no_lab || "",
    lingkungan: pengaturan.lingkungan,
    resource: resourceType,
    aksi,
    status: hasil.ok ? "berhasil" : "gagal",
    http_status: hasil.status || null,
    resource_id_satusehat: hasil.ok ? teks(hasil.data?.id) || id || null : null,
    pesan_error: hasil.ok ? "" : pesanFhir(hasil),
  });
}