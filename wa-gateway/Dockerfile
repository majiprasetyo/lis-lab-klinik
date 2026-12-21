# Runtime image ringan untuk sidecar WhatsApp Gateway (oxidezap/whatsapp-rust).
# Biner Linux (kompilasi di rust:1.95-bookworm) dibuild otomatis oleh GitHub Actions
# dan diunduh saat deploy agar VPS tidak pernah terbebani kompilasi Rust.
# Untuk build lokal dari source: docker build -f wa-gateway/Dockerfile.source wa-gateway
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libsqlite3-0 curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ARG WA_PREBUILT_URL=https://github.com/majiprasetyo/lis-lab-klinik/releases/download/wa-gateway-bin/lis-wa-gateway-linux-amd64
ARG WA_VERSION=latest
RUN echo "Mengunduh biner lis-wa-gateway (${WA_VERSION})..." \
    && curl -fsSL --retry 3 --retry-delay 2 "$WA_PREBUILT_URL" -o /usr/local/bin/lis-wa-gateway \
    && chmod +x /usr/local/bin/lis-wa-gateway

ENV WA_DB_PATH=/data/whatsapp.db \
    WA_BIND_ADDR=0.0.0.0:8090 \
    RUST_LOG=info

VOLUME ["/data"]
EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8090/health || exit 1

CMD ["lis-wa-gateway"]
