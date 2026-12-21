//! Sidecar HTTP WhatsApp Gateway untuk LIS Lab Klinik UPTD Labkes Purwakarta.
//! Menggunakan `oxidezap/whatsapp-rust` (v0.9) dengan sesi SQLite persisten.
//!
//! Hanya berjalan pada jaringan internal Docker (`WA_BIND_ADDR=0.0.0.0:8090`)
//! dan dilindungi header `Authorization: Bearer <WA_GATEWAY_SECRET>`.

use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::{DefaultBodyLimit, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, post};
use axum::{Json, Router};
use base64::Engine;
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use whatsapp_rust::pair_code::PairCodeOptions;
use whatsapp_rust::prelude::*;
use whatsapp_rust::wacore::download::MediaType;

const MAX_DOC_BYTES: usize = 15 * 1024 * 1024; // 15 MiB

#[derive(Debug, Clone, Serialize)]
struct GatewayStatus {
    status: String,
    connected: bool,
    qr_code: Option<String>,
    qr_expires_at: Option<u64>,
    pair_code: Option<String>,
    pair_expires_at: Option<u64>,
    connected_jid: Option<String>,
    last_error: Option<String>,
}

impl Default for GatewayStatus {
    fn default() -> Self {
        Self {
            status: "starting".to_string(),
            connected: false,
            qr_code: None,
            qr_expires_at: None,
            pair_code: None,
            pair_expires_at: None,
            connected_jid: None,
            last_error: None,
        }
    }
}

#[derive(Clone)]
struct AppState {
    secret: String,
    status: Arc<RwLock<GatewayStatus>>,
    client: Arc<RwLock<Option<Arc<Client>>>>,
}

#[derive(Deserialize)]
struct PairCodeReq {
    phone_number: String,
}

#[derive(Deserialize)]
struct SendTextReq {
    phone: String,
    text: String,
}

#[derive(Deserialize)]
struct SendDocumentReq {
    phone: String,
    filename: String,
    mimetype: Option<String>,
    caption: Option<String>,
    data_base64: String,
}

#[derive(Serialize)]
struct ApiError {
    ok: bool,
    detail: String,
}

#[derive(Serialize)]
struct SendOk {
    ok: bool,
    message_id: String,
    to: String,
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn err_resp(code: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<ApiError>) {
    (
        code,
        Json(ApiError {
            ok: false,
            detail: msg.into(),
        }),
    )
}

fn check_auth(state: &AppState, headers: &HeaderMap) -> Result<(), (StatusCode, Json<ApiError>)> {
    if state.secret.is_empty() {
        return Err(err_resp(
            StatusCode::SERVICE_UNAVAILABLE,
            "WA_GATEWAY_SECRET belum diisi di server",
        ));
    }
    let auth = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let token = auth.strip_prefix("Bearer ").unwrap_or("").trim();
    if token.is_empty() || token != state.secret {
        return Err(err_resp(StatusCode::UNAUTHORIZED, "Kunci gateway WhatsApp tidak valid"));
    }
    Ok(())
}

/// Normalisasi nomor HP Indonesia ke digit internasional (mis. 0812xxx -> 62812xxx).
fn normalize_phone(raw: &str) -> Result<String, String> {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 9 || digits.len() > 16 {
        return Err("Nomor WhatsApp tidak valid (harus 9–16 digit).".to_string());
    }
    let intl = if let Some(rest) = digits.strip_prefix('0') {
        format!("62{rest}")
    } else if digits.starts_with('8') {
        format!("62{digits}")
    } else {
        digits
    };
    Ok(intl)
}

fn phone_to_jid(raw: &str) -> Result<Jid, String> {
    let phone = normalize_phone(raw)?;
    format!("{phone}@s.whatsapp.net")
        .parse::<Jid>()
        .map_err(|e| format!("Gagal membentuk JID WhatsApp: {e}"))
}

async fn require_connected_client(
    state: &AppState,
) -> Result<Arc<Client>, (StatusCode, Json<ApiError>)> {
    let st = state.status.read().await;
    if !st.connected {
        return Err(err_resp(
            StatusCode::CONFLICT,
            format!(
                "WhatsApp belum terhubung (status: {}). Scan QR atau tautkan perangkat di menu Integrasi WhatsApp.",
                st.status
            ),
        ));
    }
    drop(st);

    let guard = state.client.read().await;
    guard.clone().ok_or_else(|| {
        err_resp(
            StatusCode::SERVICE_UNAVAILABLE,
            "Klien WhatsApp sedang memulai ulang",
        )
    })
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "ok": true }))
}

async fn status_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<GatewayStatus>, (StatusCode, Json<ApiError>)> {
    check_auth(&state, &headers)?;
    let mut st = state.status.read().await.clone();
    let now = unix_now();
    if let Some(exp) = st.qr_expires_at
        && now > exp
    {
        st.qr_code = None;
        st.qr_expires_at = None;
    }
    if let Some(exp) = st.pair_expires_at
        && now > exp
    {
        st.pair_code = None;
        st.pair_expires_at = None;
    }
    Ok(Json(st))
}

async fn pair_code_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<PairCodeReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    check_auth(&state, &headers)?;
    let phone = normalize_phone(&req.phone_number)
        .map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;

    let client = {
        let guard = state.client.read().await;
        guard.clone()
    }
    .ok_or_else(|| {
        err_resp(
            StatusCode::SERVICE_UNAVAILABLE,
            "Klien WhatsApp belum siap, coba lagi beberapa detik lagi.",
        )
    })?;

    let options = PairCodeOptions {
        phone_number: phone.clone(),
        ..Default::default()
    };
    let code = client
        .pair_with_code(options)
        .await
        .map_err(|e| err_resp(StatusCode::BAD_GATEWAY, format!("Gagal meminta kode pairing: {e}")))?;

    {
        let mut st = state.status.write().await;
        st.pair_code = Some(code.clone());
        st.pair_expires_at = Some(unix_now() + 160);
        st.last_error = None;
    }

    Ok(Json(serde_json::json!({
        "ok": true,
        "code": code,
        "phone_number": phone
    })))
}

async fn logout_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    check_auth(&state, &headers)?;
    let client = {
        let guard = state.client.read().await;
        guard.clone()
    };

    if let Some(c) = client {
        c.logout().await;
    }

    {
        let mut st = state.status.write().await;
        st.status = "logged_out".to_string();
        st.connected = false;
        st.connected_jid = None;
        st.qr_code = None;
        st.qr_expires_at = None;
        st.pair_code = None;
        st.pair_expires_at = None;
        st.last_error = None;
    }

    Ok(Json(serde_json::json!({
        "ok": true,
        "message": "Sesi WhatsApp diputuskan. QR baru akan muncul otomatis dalam beberapa detik."
    })))
}

async fn send_text_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<SendTextReq>,
) -> Result<Json<SendOk>, (StatusCode, Json<ApiError>)> {
    check_auth(&state, &headers)?;
    let text = req.text.trim();
    if text.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Isi pesan tidak boleh kosong."));
    }
    let jid = phone_to_jid(&req.phone).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
    let client = require_connected_client(&state).await?;

    let sent = client
        .send_message(jid, wa::Message::text(text))
        .await
        .map_err(|e| err_resp(StatusCode::BAD_GATEWAY, format!("Gagal mengirim pesan WA: {e}")))?;

    Ok(Json(SendOk {
        ok: true,
        message_id: sent.message_id.to_string(),
        to: sent.to.to_string(),
    }))
}

async fn send_document_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<SendDocumentReq>,
) -> Result<Json<SendOk>, (StatusCode, Json<ApiError>)> {
    check_auth(&state, &headers)?;
    let jid = phone_to_jid(&req.phone).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
    let filename = req.filename.trim();
    if filename.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Nama berkas wajib diisi."));
    }

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(req.data_base64.trim())
        .map_err(|e| err_resp(StatusCode::BAD_REQUEST, format!("Base64 lampiran tidak valid: {e}")))?;

    if bytes.is_empty() || bytes.len() > MAX_DOC_BYTES {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Ukuran lampiran harus antara 1 byte dan 15 MB.",
        ));
    }

    let client = require_connected_client(&state).await?;
    let upload = client
        .upload(bytes, MediaType::Document, Default::default())
        .await
        .map_err(|e| {
            err_resp(
                StatusCode::BAD_GATEWAY,
                format!("Gagal mengunggah lampiran PDF ke CDN WhatsApp: {e}"),
            )
        })?;

    let mimetype = req
        .mimetype
        .filter(|m| !m.trim().is_empty())
        .unwrap_or_else(|| "application/pdf".to_string());
    let caption = req.caption.and_then(|c| {
        let trimmed = c.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    });

    let message = {
        let mut msg = wa::Message::default();
        msg.document_message = whatsapp_rust::protobuf::MessageField::some({
            let mut doc = wa::message::DocumentMessage::default();
            doc.url = Some(upload.url.clone());
            doc.direct_path = Some(upload.direct_path.clone());
            doc.media_key = Some(upload.media_key.to_vec());
            doc.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
            doc.file_sha256 = Some(upload.file_sha256.to_vec());
            doc.file_length = Some(upload.file_length);
            doc.media_key_timestamp = Some(upload.media_key_timestamp);
            doc.file_name = Some(filename.to_string());
            doc.title = Some(filename.to_string());
            doc.mimetype = Some(mimetype);
            doc.caption = caption;
            doc
        });
        msg
    };

    let sent = client
        .send_message(jid, message)
        .await
        .map_err(|e| {
            err_resp(
                StatusCode::BAD_GATEWAY,
                format!("Gagal mengirim dokumen WA: {e}"),
            )
        })?;

    Ok(Json(SendOk {
        ok: true,
        message_id: sent.message_id.to_string(),
        to: sent.to.to_string(),
    }))
}

async fn run_whatsapp_supervisor(state: AppState, db_path: String) {
    loop {
        {
            let mut st = state.status.write().await;
            st.status = "starting".to_string();
            st.connected = false;
        }

        let store = match SqliteStore::open(&db_path).await {
            Ok(s) => s,
            Err(e) => {
                error!("Gagal membuka SQLite store ({db_path}): {e}");
                let mut st = state.status.write().await;
                st.status = "disconnected".to_string();
                st.last_error = Some(format!("SQLite error: {e}"));
                drop(st);
                tokio::time::sleep(Duration::from_secs(5)).await;
                continue;
            }
        };

        let st_qr = state.status.clone();
        let st_pair = state.status.clone();
        let st_conn = state.status.clone();
        let st_out = state.status.clone();
        let st_ev = state.status.clone();

        let bot = match Bot::builder()
            .with_backend(store)
            .on_qr_code(move |code, timeout| {
                let st = st_qr.clone();
                async move {
                    info!("QR WhatsApp baru diterima (berlaku {} detik)", timeout.as_secs());
                    let mut guard = st.write().await;
                    guard.status = "qr_ready".to_string();
                    guard.connected = false;
                    guard.qr_code = Some(code);
                    guard.qr_expires_at = Some(unix_now() + timeout.as_secs());
                    guard.last_error = None;
                }
            })
            .on_pair_code(move |code, timeout| {
                let st = st_pair.clone();
                async move {
                    info!("Kode pairing WhatsApp diterima (berlaku {} detik)", timeout.as_secs());
                    let mut guard = st.write().await;
                    guard.pair_code = Some(code);
                    guard.pair_expires_at = Some(unix_now() + timeout.as_secs());
                    guard.last_error = None;
                }
            })
            .on_event(move |event, _client| {
                let st = st_ev.clone();
                async move {
                    if let Event::PairSuccess(info_pair) = &*event {
                        let mut guard = st.write().await;
                        guard.connected_jid = Some(info_pair.id.to_string());
                    }
                }
            })
            .on_connected(move |client| {
                let st = st_conn.clone();
                async move {
                    info!("WhatsApp Gateway terhubung!");
                    let snap = client.persistence_manager().get_device_snapshot();
                    let jid = snap.pn.as_ref().map(|j| j.to_string());
                    let mut guard = st.write().await;
                    guard.status = "connected".to_string();
                    guard.connected = true;
                    if jid.is_some() {
                        guard.connected_jid = jid;
                    }
                    guard.qr_code = None;
                    guard.qr_expires_at = None;
                    guard.pair_code = None;
                    guard.pair_expires_at = None;
                    guard.last_error = None;
                }
            })
            .on_logged_out(move |info_out| {
                let st = st_out.clone();
                async move {
                    warn!("Sesi WhatsApp logout: {info_out:?}");
                    let mut guard = st.write().await;
                    guard.status = "logged_out".to_string();
                    guard.connected = false;
                    guard.connected_jid = None;
                    guard.qr_code = None;
                    guard.qr_expires_at = None;
                }
            })
            .build()
            .await
        {
            Ok(b) => b,
            Err(e) => {
                error!("Gagal membangun klien whatsapp-rust: {e}");
                let mut st = state.status.write().await;
                st.status = "disconnected".to_string();
                st.last_error = Some(format!("Init error: {e}"));
                drop(st);
                tokio::time::sleep(Duration::from_secs(5)).await;
                continue;
            }
        };

        {
            let mut client_slot = state.client.write().await;
            *client_slot = Some(bot.client());
        }

        bot.run().await;

        {
            let mut client_slot = state.client.write().await;
            *client_slot = None;
            let mut st = state.status.write().await;
            st.connected = false;
            if st.status == "connected" {
                st.status = "disconnected".to_string();
            }
        }

        warn!("Loop bot WhatsApp berhenti; menyambung ulang dalam 3 detik…");
        tokio::time::sleep(Duration::from_secs(3)).await;
    }
}

#[tokio::main]
async fn main() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    let bind_addr =
        std::env::var("WA_BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:8090".to_string());
    let db_path =
        std::env::var("WA_DB_PATH").unwrap_or_else(|_| "/data/whatsapp.db".to_string());
    let secret = std::env::var("WA_GATEWAY_SECRET").unwrap_or_default();

    if secret.is_empty() {
        warn!("WA_GATEWAY_SECRET kosong — seluruh endpoint terproteksi akan menolak permintaan.");
    }

    let state = AppState {
        secret,
        status: Arc::new(RwLock::new(GatewayStatus::default())),
        client: Arc::new(RwLock::new(None)),
    };

    let supervisor_state = state.clone();
    tokio::spawn(async move {
        run_whatsapp_supervisor(supervisor_state, db_path).await;
    });

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/status", get(status_handler))
        .route("/pair-code", post(pair_code_handler))
        .route("/logout", post(logout_handler))
        .route("/send-text", post(send_text_handler))
        .route("/send-document", post(send_document_handler))
        .layer(DefaultBodyLimit::max(24 * 1024 * 1024))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr)
        .await
        .expect("Gagal bind port WA Gateway");
    info!("LIS WhatsApp Gateway (whatsapp-rust) aktif di http://{bind_addr}");

    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
            info!("Menerima sinyal berhenti, menutup WA Gateway…");
        })
        .await
        .expect("Server HTTP WA Gateway berhenti karena galat");
}
