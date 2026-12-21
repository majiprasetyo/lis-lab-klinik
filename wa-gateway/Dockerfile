# Multi-stage build untuk sidecar WhatsApp Gateway (oxidezap/whatsapp-rust).
FROM rust:1.95-bookworm AS builder

WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libsqlite3-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
COPY src ./src

RUN cargo build --release

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libsqlite3-0 curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /build/target/release/lis-wa-gateway /usr/local/bin/lis-wa-gateway

ENV WA_DB_PATH=/data/whatsapp.db \
    WA_BIND_ADDR=0.0.0.0:8090 \
    RUST_LOG=info

VOLUME ["/data"]
EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8090/health || exit 1

CMD ["lis-wa-gateway"]
