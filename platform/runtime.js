// Pengganti `base44:runtime`: secrets dibaca dari variabel lingkungan (file .env di VPS).
export const secrets = {
  get(name) {
    const v = process.env[name];
    return v === undefined || v === "" ? undefined : v;
  },
};
