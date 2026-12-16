use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{ClientConfig, DigitallySignedStruct, Error as TlsError, SignatureScheme};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::{mpsc, Mutex};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{connect_async_tls_with_config, Connector};

#[derive(Default)]
struct LanState {
    connections: Mutex<HashMap<String, mpsc::UnboundedSender<Message>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LanEvent {
    connection_id: String,
    kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<u16>,
}

impl LanEvent {
    fn simple(connection_id: &str, kind: &'static str) -> Self {
        Self {
            connection_id: connection_id.to_owned(),
            kind,
            text: None,
            reason: None,
            code: None,
        }
    }

    fn closed(connection_id: &str, reason: impl Into<String>, code: Option<u16>) -> Self {
        Self {
            connection_id: connection_id.to_owned(),
            kind: "closed",
            text: None,
            reason: Some(reason.into()),
            code,
        }
    }
}

fn emit(app: &AppHandle, event: LanEvent) {
    let _ = app.emit("lan-event", event);
}

/// Verifies the leaf certificate byte-for-byte against the SPKI-fingerprint-style
/// fingerprint carried in the pairing QR code. AgentBell rotates its self-signed
/// certificate only when the host identity is re-created, which requires re-pairing.
#[derive(Debug)]
struct PinnedCertificateVerifier {
    fingerprint: [u8; 32],
}

impl PinnedCertificateVerifier {
    fn new(fingerprint: [u8; 32]) -> Self {
        Self { fingerprint }
    }
}

#[allow(deprecated)]
impl ServerCertVerifier for PinnedCertificateVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, TlsError> {
        let actual: [u8; 32] = Sha256::digest(end_entity.as_ref()).into();
        if actual == self.fingerprint {
            Ok(ServerCertVerified::assertion())
        } else {
            Err(TlsError::General(
                "certificate fingerprint does not match the pairing invite".to_owned(),
            ))
        }
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        let provider = rustls::crypto::ring::default_provider();
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        let provider = rustls::crypto::ring::default_provider();
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        rustls::crypto::ring::default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}

fn parse_fingerprint(value: &str) -> Result<[u8; 32], String> {
    let bytes = value.as_bytes();
    if bytes.len() != 64 {
        return Err("证书指纹应为 64 位十六进制".to_owned());
    }
    let mut out = [0u8; 32];
    for (index, pair) in bytes.chunks_exact(2).enumerate() {
        let hi = (pair[0] as char)
            .to_digit(16)
            .ok_or_else(|| "证书指纹应为 64 位十六进制".to_owned())?;
        let lo = (pair[1] as char)
            .to_digit(16)
            .ok_or_else(|| "证书指纹应为 64 位十六进制".to_owned())?;
        out[index] = ((hi << 4) | lo) as u8;
    }
    Ok(out)
}

#[allow(deprecated)]
fn tls_config(fingerprint: [u8; 32]) -> Result<ClientConfig, TlsError> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let builder = ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(PinnedCertificateVerifier::new(fingerprint)));
    Ok(builder.with_no_client_auth())
}

async fn run_connection(
    app: AppHandle,
    connection_id: String,
    url: String,
    fingerprint: [u8; 32],
    mut outgoing: mpsc::UnboundedReceiver<Message>,
) {
    let config = match tls_config(fingerprint) {
        Ok(config) => config,
        Err(error) => {
            emit(&app, LanEvent::closed(&connection_id, error.to_string(), None));
            return;
        }
    };
    let connector = Connector::Rustls(Arc::new(config));
    let connect = async {
        let mut request = url.into_client_request().map_err(|error| error.to_string())?;
        request.headers_mut().insert(
            "Sec-WebSocket-Protocol",
            HeaderValue::from_static("agentbell.v1"),
        );
        connect_async_tls_with_config(request, None, true, Some(connector))
            .await
            .map_err(|error| error.to_string())
    };
    let (ws, _) = match tokio::time::timeout(Duration::from_secs(12), connect).await {
        Ok(Ok(pair)) => pair,
        Ok(Err(error)) => {
            emit(&app, LanEvent::closed(&connection_id, error, None));
            return;
        }
        Err(_) => {
            emit(
                &app,
                LanEvent::closed(&connection_id, "连接电脑超时，请确认处于同一局域网", None),
            );
            return;
        }
    };
    emit(&app, LanEvent::simple(&connection_id, "open"));

    let (mut write, mut read) = ws.split();
    loop {
        tokio::select! {
            incoming = read.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        emit(&app, LanEvent {
                            connection_id: connection_id.clone(),
                            kind: "message",
                            text: Some(text.to_string()),
                            reason: None,
                            code: None,
                        });
                    }
                    Some(Ok(Message::Close(frame))) => {
                        let code = frame.as_ref().map(|f| f.code.into());
                        let reason = frame
                            .map(|f| f.reason.to_string())
                            .filter(|text| !text.is_empty())
                            .unwrap_or_else(|| "电脑关闭了连接".to_owned());
                        emit(&app, LanEvent::closed(&connection_id, reason, code));
                        break;
                    }
                    Some(Ok(_)) => {}
                    Some(Err(error)) => {
                        emit(&app, LanEvent::closed(&connection_id, error.to_string(), None));
                        break;
                    }
                    None => {
                        emit(&app, LanEvent::closed(&connection_id, "连接已断开", None));
                        break;
                    }
                }
            }
            outbound = outgoing.recv() => {
                match outbound {
                    Some(message) => {
                        if let Err(error) = write.send(message).await {
                            emit(&app, LanEvent::closed(&connection_id, error.to_string(), None));
                            break;
                        }
                    }
                    None => {
                        let _ = tokio::time::timeout(
                            Duration::from_secs(2),
                            write.send(Message::Close(None)),
                        ).await;
                        let _ = write.close().await;
                        break;
                    }
                }
            }
        }
    }
}

/// Applies the app-level orientation preference to the hosting Android activity.
/// Desktop shells validate the preference and keep their resizable window.
#[tauri::command]
async fn set_screen_orientation(app: AppHandle, orientation: String) -> Result<(), String> {
    let mode = match orientation.as_str() {
        "system" => -1_i32,    // SCREEN_ORIENTATION_UNSPECIFIED
        "portrait" => 1_i32,   // SCREEN_ORIENTATION_PORTRAIT
        "landscape" => 6_i32,  // SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        other => return Err(format!("unsupported orientation: {other}")),
    };
    #[cfg(target_os = "android")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(apply_android_orientation(mode));
        })
        .map_err(|error| format!("failed to schedule orientation change: {error}"))?;
        return tokio::time::timeout(Duration::from_secs(2), rx)
            .await
            .map_err(|_| "orientation change timed out".to_owned())?
            .map_err(|_| "orientation change was cancelled".to_owned())?;
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, mode);
        Ok(())
    }
}

#[cfg(target_os = "android")]
fn apply_android_orientation(mode: i32) -> Result<(), String> {
    use jni::objects::{JObject, JValue};
    use jni::JavaVM;

    // `ndk_context` only exposes the Application context, which has no
    // `setRequestedOrientation` method. Tao keeps the live Activity handle;
    // use that so the call reaches the real window.
    let context = tao::platform::android::prelude::main_android_context()
        .ok_or_else(|| "android activity context is not ready".to_owned())?;
    let vm = unsafe { JavaVM::from_raw(context.java_vm.cast()) }
        .map_err(|error| format!("android JVM unavailable: {error}"))?;
    let mut env = vm
        .attach_current_thread()
        .map_err(|error| format!("android JNI attach failed: {error}"))?;
    let activity = unsafe { JObject::from_raw(context.context_jobject.cast()) };
    let result = env.call_method(
        &activity,
        "setRequestedOrientation",
        "(I)V",
        &[JValue::Int(mode)],
    );
    std::mem::forget(activity);
    if result.is_err() && env.exception_check().unwrap_or(false) {
        let _ = env.exception_describe();
        let _ = env.exception_clear();
    }
    result
        .map(|_| ())
        .map_err(|error| format!("setRequestedOrientation failed: {error}"))
}

#[tauri::command]
async fn lan_connect(
    app: AppHandle,
    state: State<'_, LanState>,
    connection_id: String,
    url: String,
    fingerprint: String,
) -> Result<(), String> {
    if !url.starts_with("wss://") {
        return Err("LAN 传输只接受 wss:// 地址".to_owned());
    }
    let fingerprint = parse_fingerprint(&fingerprint)?;
    let (sender, receiver) = mpsc::unbounded_channel();
    {
        let mut connections = state.connections.lock().await;
        if connections.contains_key(&connection_id) {
            return Err("连接 ID 已存在".to_owned());
        }
        connections.insert(connection_id.clone(), sender);
    }
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        run_connection(handle.clone(), connection_id.clone(), url, fingerprint, receiver).await;
        handle.state::<LanState>().connections.lock().await.remove(&connection_id);
    });
    Ok(())
}

#[tauri::command]
async fn lan_send(
    state: State<'_, LanState>,
    connection_id: String,
    message: String,
) -> Result<(), String> {
    let sender = {
        let connections = state.connections.lock().await;
        connections.get(&connection_id).cloned()
    };
    let sender = sender.ok_or_else(|| "LAN 连接已关闭".to_owned())?;
    sender
        .send(Message::Text(message.into()))
        .map_err(|_| "LAN 连接已关闭".to_owned())
}

#[tauri::command]
async fn lan_close(state: State<'_, LanState>, connection_id: String) -> Result<(), String> {
    state.connections.lock().await.remove(&connection_id);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(LanState::default())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_standby::init())
        .invoke_handler(tauri::generate_handler![
            set_screen_orientation,
            lan_connect,
            lan_send,
            lan_close
        ])
        .run(tauri::generate_context!())
        .expect("error while running AgentBell");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fingerprint_parser_accepts_hex_and_rejects_bad_input() {
        let fingerprint = "ab".repeat(32);
        assert_eq!(parse_fingerprint(&fingerprint).unwrap(), [0xab; 32]);
        assert!(parse_fingerprint("ab").is_err());
        assert!(parse_fingerprint(&"zz".repeat(32)).is_err());
        assert!(parse_fingerprint(&"AB".repeat(32)).is_ok());
    }

    #[test]
    fn pinned_verifier_checks_the_leaf_certificate_digest() {
        use rustls::client::danger::ServerCertVerifier;
        let cert = CertificateDer::from(vec![1u8, 2, 3, 4]);
        let expected: [u8; 32] = Sha256::digest(cert.as_ref()).into();
        let server_name = ServerName::try_from("host.local").unwrap();
        let verifier = PinnedCertificateVerifier::new(expected);
        assert!(verifier
            .verify_server_cert(&cert, &[], &server_name, &[], UnixTime::since_unix_epoch(Duration::ZERO))
            .is_ok());
        let wrong = PinnedCertificateVerifier::new([0u8; 32]);
        assert!(wrong
            .verify_server_cert(&cert, &[], &server_name, &[], UnixTime::since_unix_epoch(Duration::ZERO))
            .is_err());
    }
}
