// Endpoint HTTP platform (pengganti API Base44) yang dipanggil dari browser:
//   /api/apps/:appId/auth/login             login email + password
//   /api/apps/public/login-info/by-id/:id   info login (MFA tidak dipakai)
//   /api/_platform/auth/*                   me, register, ganti password, status password
//   /api/_platform/entities/:Nama/:metode   akses data sebagai pengguna yang login (aturan akses berlaku)
//   /api/_platform/files/*                  unggah, tautan bertanda tangan, unduh
import fs from "node:fs";
import { Readable } from "node:stream";
import {
  PlatformError, changePassword, entityHandler, initDatabase, login, openSignedFile, passwordStatus,
  register, saveFile, signFileUrl, tokenFromRequest, userFromToken,
} from "./core.js";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data ?? null), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const ENTITY_METHODS = new Set(["list", "filter", "get", "count", "create", "bulkCreate", "update", "bulkUpdate", "updateMany", "delete", "deleteMany", "upsert"]);

let initPromise;
export function ensureInit() {
  return (initPromise ??= initDatabase().catch((e) => {
    initPromise = undefined;
    throw e;
  }));
}

async function body(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export async function handlePlatform(request, { ip = "" } = {}) {
  const url = new URL(request.url);
  const p = url.pathname;
  if (!p.startsWith("/api/_platform/") && !p.startsWith("/api/apps/")) return null;

  try {
    await ensureInit();
    const method = request.method.toUpperCase();

    // ── Auth ──
    let m;
    if ((m = /^\/api\/apps\/[^/]+\/auth\/login$/.exec(p)) && method === "POST") {
      const { email, password } = await body(request);
      const r = await login(email, password, ip);
      return json({ access_token: r.access_token, user: r.user, must_change_password: r.must_change_password });
    }
    if (/^\/api\/apps\/public\/login-info\/by-id\/[^/]+$/.test(p)) {
      return json({ auth_config: { mfa_policy: "off", enable_username_password: true, enable_google_login: false } });
    }
    if (p.startsWith("/api/apps/")) return json({ error: { message: "Tidak tersedia di server ini" } }, 404);

    const user = await userFromToken(tokenFromRequest(request));

    if (p === "/api/_platform/auth/me" && method === "GET") {
      if (!user) return json({ detail: "Belum login", error: { message: "Belum login" } }, 401);
      const { must_change } = await passwordStatus(user);
      return json({ ...user, must_change_password: must_change });
    }
    if (p === "/api/_platform/auth/register" && method === "POST") {
      const { email, password, full_name } = await body(request);
      return json(await register({ email, password, full_name }));
    }
    if (p === "/api/_platform/auth/change-password" && method === "POST") {
      const { current_password, new_password } = await body(request);
      return json(await changePassword(user, current_password, new_password));
    }
    if (p === "/api/_platform/auth/password-status" && method === "GET") {
      return json(await passwordStatus(user));
    }

    // ── Entitas ──
    if ((m = /^\/api\/_platform\/entities\/([A-Za-z][A-Za-z0-9_]*)\/([A-Za-z]+)$/.exec(p)) && method === "POST") {
      const [, name, fn] = m;
      if (!ENTITY_METHODS.has(fn)) return json({ detail: "Metode tidak dikenal" }, 404);
      if (!user) return json({ detail: "Belum login" }, 401);
      const { args = [] } = await body(request);
      const result = await entityHandler({ user, service: false }, name)[fn](...(Array.isArray(args) ? args : []));
      return json(result);
    }

    // ── Berkas ──
    if (p === "/api/_platform/files/upload" && method === "POST") {
      if (!user) return json({ detail: "Belum login" }, 401);
      const form = await request.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return json({ detail: "Berkas tidak ada" }, 400);
      return json(await saveFile({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, mime: file.type, user }));
    }
    if (p === "/api/_platform/files/sign" && method === "POST") {
      if (!user) return json({ detail: "Belum login" }, 401);
      const { file_uri, expires_in } = await body(request);
      return json(signFileUrl(file_uri, expires_in));
    }
    if (p === "/api/_platform/files/get" && method === "GET") {
      const f = await openSignedFile(url.searchParams);
      const stream = Readable.toWeb(fs.createReadStream(f.file));
      return new Response(stream, {
        headers: {
          "content-type": f.mime,
          "content-length": String(f.size),
          "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
          "cache-control": "private, max-age=300",
          "x-content-type-options": "nosniff",
        },
      });
    }

    return json({ detail: "Tidak ditemukan" }, 404);
  } catch (e) {
    if (e instanceof PlatformError || (e?.status && e.status < 500)) {
      return json({ detail: e.message, message: e.message, error: { message: e.message } }, e.status || 400);
    }
    console.error("[platform]", request.method, p, e);
    return json({ detail: "Terjadi kesalahan di server", error: { message: "Terjadi kesalahan di server" } }, 500);
  }
}
