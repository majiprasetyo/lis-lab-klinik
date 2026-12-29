// Server produksi LIS Lab Klinik (Node.js). Menjalankan:
//   1. berkas statis hasil build (dist/client),
//   2. endpoint platform (/api/_platform, /api/apps) — login, data, berkas,
//   3. aplikasi TanStack Start (halaman + fungsi server) dari dist/server/server.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { serve } from "@hono/node-server";
import { closeDb, fileStream, mimeOf, openAppIcon } from "lis-platform/core";
import { ensureInit, handlePlatform } from "lis-platform/http";
import { mulaiPembacaQris } from "./qris-gmail.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = path.join(root, "dist", "client");
const { default: app } = await import(pathToFileURL(path.join(root, "dist", "server", "server.js")).href);

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";

function staticFile(pathname, signal) {
  if (pathname === "/" || pathname.includes("\0")) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const file = path.join(clientDir, path.normalize(decoded));
  if (!file.startsWith(clientDir + path.sep)) return null;
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return null;
  const immutable = pathname.startsWith("/assets/");
  const ext = path.extname(file).toLowerCase();
  const type = { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
    ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".map": "application/json", ".html": "text/html; charset=utf-8",
    ".webmanifest": "application/manifest+json" }[ext] || mimeOf(file);
  return new Response(fileStream(file, signal), {
    headers: {
      "content-type": type,
      "content-length": String(stat.size),
      "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=3600",
    },
  });
}

// Base44 menyisipkan logo aplikasi sebagai ikon tab; di sini /favicon.ico memakai logo dari Pengaturan.
async function favicon(signal) {
  const icon = await openAppIcon().catch(() => null);
  if (!icon) return new Response(null, { status: 204, headers: { "cache-control": "public, max-age=300" } });
  return new Response(fileStream(icon.file, signal), {
    headers: { "content-type": icon.mime, "content-length": String(icon.size), "cache-control": "public, max-age=3600" },
  });
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
};

async function handle(request, env) {
  // Harus dibaca di awal: @hono/node-server hanya membatalkan signal yang sudah dibuat sebelum koneksi putus.
  const { signal } = request;
  const url = new URL(request.url);
  if (url.pathname.endsWith(".map")) return new Response("Not found", { status: 404 });
  if (url.pathname === "/healthz") return new Response("ok");
  if (url.pathname === "/favicon.ico") return favicon(signal);
  const ip = env?.incoming?.socket?.remoteAddress || "";
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const res =
    (await handlePlatform(request, { ip: forwarded || ip })) ??
    (request.method === "GET" || request.method === "HEAD" ? staticFile(url.pathname, signal) : null) ??
    (await app.fetch(request));
  try {
    // Halaman selalu ditanyakan ulang ke server, agar tidak menunjuk berkas versi lama yang sudah dihapus.
    if (res.headers.get("content-type")?.startsWith("text/html") && !res.headers.has("cache-control")) {
      res.headers.set("cache-control", "no-cache");
    }
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
  } catch {
    /* header respons tidak bisa diubah (mis. Response.redirect) */
  }
  return res;
}

await ensureInit();
// Notifikasi QRIS dari Gmail (hanya bila QRIS_GMAIL_* diisi di .env).
mulaiPembacaQris();
// overrideGlobalObjects: false — tanpa ini @hono/node-server mengganti Request/Response global dengan kelas
// versinya sendiri; `Response.json()` lalu menghasilkan objek yang gagal `instanceof Response`, sehingga
// TanStack menganggap route server (mis. /api/wilayah) tidak mengembalikan respons → 500.
const server = serve({ fetch: handle, port, hostname: host, overrideGlobalObjects: false }, (info) => {
  console.log(`LIS Lab Klinik berjalan di http://${host}:${info.port}`);
});

const shutdown = () => {
  console.log("Menghentikan server...");
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 10000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
