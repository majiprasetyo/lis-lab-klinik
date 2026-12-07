// Pengganti `@base44/sdk` di sisi server (fungsi server & route API aplikasi).
// Semua akses data berjalan langsung ke PostgreSQL di proses yang sama.
import { createServerClient, tokenFromRequest } from "./core.js";

/** Klien yang bertindak sebagai pengunjung (token dari header Authorization). */
export function createClientFromRequest(request) {
  return createServerClient({ token: tokenFromRequest(request) });
}

export function createClient({ token } = {}) {
  const client = createServerClient({ token: token || null });
  // Metode khusus browser; saat render di server cukup tidak melakukan apa-apa.
  Object.assign(client.auth, {
    hasToken: () => !!token,
    setToken: () => {},
    logout: () => {},
    redirectToLogin: () => {},
  });
  return client;
}

// Di server tidak ada localStorage.
export function getAccessToken() {
  return null;
}
