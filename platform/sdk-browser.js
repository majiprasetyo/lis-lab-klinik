// Pengganti `@base44/sdk` di browser. Semua panggilan diteruskan ke endpoint /api/_platform di server sendiri.
const STORAGE_KEY = "base44_access_token";
const hasWindow = typeof window !== "undefined";

function saveToken(token) {
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    /* mode privat */
  }
}

function clearToken() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem("token");
  } catch {
    /* abaikan */
  }
}

/** Token dari ?access_token= (sekali pakai, lalu disimpan) atau dari localStorage. */
export function getAccessToken() {
  if (!hasWindow) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("access_token");
    if (fromUrl) {
      saveToken(fromUrl);
      params.delete("access_token");
      const q = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
      return fromUrl;
    }
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function apiError(status, payload, fallback) {
  const message = payload?.error?.message || payload?.detail || payload?.message || fallback || `Permintaan gagal (${status})`;
  return Object.assign(new Error(message), { status, data: payload, response: { status, data: payload } });
}

async function call(path, { method = "POST", body, form, batasMs } = {}) {
  const token = getAccessToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res;
  let text;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: batasMs ? AbortSignal.timeout(batasMs) : undefined,
    });
    text = await res.text();
  } catch (e) {
    throw Object.assign(new Error("Tidak dapat terhubung ke server. Periksa koneksi jaringan."), { status: 0, cause: e });
  }
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { detail: text };
  }
  if (!res.ok) throw apiError(res.status, payload);
  return payload;
}

const ENTITY_METHODS = ["list", "filter", "get", "count", "create", "bulkCreate", "update", "bulkUpdate", "updateMany", "delete", "deleteMany", "upsert"];

function entityHandler(name) {
  const h = {};
  for (const m of ENTITY_METHODS) h[m] = (...args) => call(`/api/_platform/entities/${name}/${m}`, { body: { args } });
  h.subscribe = () => () => {};
  return h;
}

const unsupported = (what) => () => Promise.reject(new Error(`${what} tidak tersedia di server ini. Hubungi admin laboratorium.`));

export function createClient() {
  const entities = new Proxy({}, {
    get(_, name) {
      if (typeof name !== "string" || name === "then" || name.startsWith("_")) return undefined;
      return entityHandler(name);
    },
  });

  const auth = {
    hasToken: () => !!getAccessToken(),
    // Seluruh aplikasi menunggu jawaban ini: beri batas waktu dan coba sekali lagi (koneksi lama yang mati).
    async me() {
      const minta = () => call("/api/_platform/auth/me", { method: "GET", batasMs: 8000 });
      try {
        return await minta();
      } catch (e) {
        if (e.status !== 0) throw e;
        return minta();
      }
    },
    setToken(token, save = true) {
      if (token && save) saveToken(token);
    },
    logout(redirectUrl) {
      clearToken();
      if (hasWindow) window.location.href = "/login";
      void redirectUrl;
    },
    redirectToLogin(nextUrl) {
      if (!hasWindow) return;
      const back = nextUrl ? new URL(nextUrl, window.location.origin).toString() : window.location.href;
      window.location.href = `/login?returnTo=${encodeURIComponent(back)}`;
    },
    async register({ email, password, full_name }) {
      const r = await call("/api/_platform/auth/register", { body: { email, password, full_name } });
      if (r?.access_token) saveToken(r.access_token);
      return r;
    },
    async changePassword({ current_password, new_password }) {
      const r = await call("/api/_platform/auth/change-password", { body: { current_password, new_password } });
      if (r?.access_token) saveToken(r.access_token);
      return r;
    },
    passwordStatus: () => call("/api/_platform/auth/password-status", { method: "GET" }),
    async updateMe(data) {
      const me = await auth.me();
      return entityHandler("User").update(me.id, data);
    },
    verifyOtp: unsupported("Verifikasi OTP"),
    resendOtp: unsupported("Kirim ulang OTP"),
    resetPasswordRequest: unsupported("Reset password lewat email"),
    resetPassword: unsupported("Reset password lewat email"),
    loginWithProvider: unsupported("Login dengan Google"),
    loginViaEmailPassword: async (email, password) => {
      const r = await call(`/api/apps/local/auth/login`, { body: { email, password } });
      if (r?.access_token) saveToken(r.access_token);
      return r;
    },
  };

  const integrations = {
    Core: {
      async UploadPrivateFile({ file }) {
        const form = new FormData();
        form.append("file", file, file.name || "berkas");
        return call("/api/_platform/files/upload", { form });
      },
      CreateFileSignedUrl: ({ file_uri, expires_in }) => call("/api/_platform/files/sign", { body: { file_uri, expires_in } }),
    },
  };

  return {
    auth,
    entities,
    integrations,
    get asServiceRole() {
      throw new Error("asServiceRole hanya boleh dipakai di kode server");
    },
  };
}

export function createClientFromRequest() {
  throw new Error("createClientFromRequest hanya untuk kode server");
}
