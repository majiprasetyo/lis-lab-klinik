import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// LIS Lab Klinik — versi server sendiri (tanpa Base44/Cloudflare).
// `@base44/sdk` dan `base44:runtime` diarahkan ke paket lokal `lis-platform` (folder platform/),
// yang menyediakan API yang sama di atas PostgreSQL. Kode halaman aplikasi tidak perlu diubah.

const NOT_PREBUNDLED = new Set(["react", "react-dom", "@tanstack/react-start", "@tanstack/react-router", "@tanstack/react-router-ssr-query", "tailwindcss-animate", "lis-platform", "pg", "@hono/node-server"]);
const { dependencies } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const PREBUNDLE = Object.keys(dependencies).filter((name) => !NOT_PREBUNDLED.has(name));
const BROWSER_PREBUNDLE = [
  "@tanstack/react-router", "@tanstack/react-router/ssr/client", "@tanstack/router-core", "@tanstack/router-core/isServer",
  "@tanstack/router-core/ssr/client", "@tanstack/router-core/scroll-restoration-script", "@tanstack/history",
  "@tanstack/start-fn-stubs", "seroval", "seroval-plugins/web", "cookie-es",
];

// Saat `npm run dev`: endpoint /api/_platform, /api/apps dan /api/entities dilayani langsung oleh lis-platform.
function platformDevServer() {
  return {
    name: "lis-platform-dev",
    apply: "serve",
    async configureServer(server) {
      const { getRequestListener } = await import("@hono/node-server");
      const { handlePlatform } = await import("lis-platform/http");
      // overrideGlobalObjects: false — lihat server/index.mjs (Response.json di route server).
      const listener = getRequestListener(
        async (request) => (await handlePlatform(request)) ?? new Response(null, { status: 404 }),
        { overrideGlobalObjects: false },
      );
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith("/api/_platform/") || req.url?.startsWith("/api/apps/") || req.url?.startsWith("/api/entities/")) {
          return listener(req, res);
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return {
    define: {
      // Dipakai halaman login untuk membentuk alamat /api/apps/<id>/auth/login.
      "import.meta.env.VITE_BASE44_APP_ID": JSON.stringify(process.env.VITE_BASE44_APP_ID || "6b0ce9fc5451317d3ec83bb2"),
    },
    resolve: {
      alias: [
        { find: /^@\//, replacement: `${fileURLToPath(new URL("./src/", import.meta.url))}` },
        { find: /^@base44\/sdk$/, replacement: "lis-platform/sdk" },
        { find: /^base44:runtime$/, replacement: "lis-platform/runtime" },
      ],
    },
    optimizeDeps: { include: [...PREBUNDLE, ...BROWSER_PREBUNDLE], exclude: ["lis-platform"] },
    environments: {
      ssr: {
        // lis-platform & pg dimuat oleh Node saat berjalan (bukan dibundel), supaya server/index.mjs dan
        // kode aplikasi memakai satu koneksi database yang sama.
        resolve: { external: ["lis-platform", "pg", "@hono/node-server"] },
        optimizeDeps: { include: PREBUNDLE },
        build: { sourcemap: true },
      },
    },
    plugins: [platformDevServer(), tanstackStart({ srcDirectory: "src" }), react()],
  };
});
