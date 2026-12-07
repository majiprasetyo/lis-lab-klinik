// Versi server sendiri: kesalahan server dicatat ke log proses (lihat `docker compose logs app`).
// Kesalahan 4xx (mis. tidak berhak, data tidak ditemukan) bukan kegagalan server, jadi tidak dicatat.
const isClientError = (e) => Number(e?.status) >= 400 && Number(e?.status) < 500;

function log(kind, where, error) {
  if (isClientError(error)) return;
  console.error(`[${new Date().toISOString()}] ${kind} ${where}:`, error?.stack || error);
}

export const recordFunctionError = (error, serverFnMeta) => log("server-fn", serverFnMeta?.name || serverFnMeta?.id || "?", error);
export const recordRequestError = (request, error) => log("request", `${request.method} ${new URL(request.url).pathname}`, error);
export const recordRouteError = (request, error, route) => log("route", route, error);
export const recordErrorResponse = (request, result) => {
  const status = result?.response?.status ?? result?.status;
  if (status >= 500) console.error(`[${new Date().toISOString()}] ${request.method} ${new URL(request.url).pathname} → ${status}`);
};
