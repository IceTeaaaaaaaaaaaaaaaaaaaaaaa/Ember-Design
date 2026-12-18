//! Google sign-in and Google Drive calls for saved projects.
//!
//! Sign-in is OAuth 2.0 for desktop apps: the system browser opens Google's consent page, Google
//! sends the browser back to a one-time `http://127.0.0.1:<port>` address this process listens
//! on, and the code it carries is exchanged for tokens with PKCE. Ember Design asks only for the
//! `drive.file` scope (the files it creates, nothing else in the user's Drive) plus the profile
//! for the account chip. The refresh token is handed to the UI, which keeps it in the app's
//! local storage.

use base64::Engine as _;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SCOPES: &str = "openid email profile https://www.googleapis.com/auth/drive.file";

/// The OAuth client the app was built with (release builds read it from CI secrets).
fn built_in() -> (String, String) {
    (option_env!("EMBER_GOOGLE_CLIENT_ID").unwrap_or("").to_string(), option_env!("EMBER_GOOGLE_CLIENT_SECRET").unwrap_or("").to_string())
}

fn client(id: &str, secret: &str) -> Result<(String, String), String> {
    let (bid, bsecret) = built_in();
    let (id, secret) = if id.trim().is_empty() { (bid, bsecret) } else { (id.trim().to_string(), secret.trim().to_string()) };
    if id.is_empty() {
        return Err("no-client".into());
    }
    Ok((id, secret))
}

/// Whether this build carries its own Google client, so sign-in works without setup.
#[tauri::command]
pub fn google_has_client() -> bool {
    !built_in().0.is_empty()
}

fn b64url(bytes: &[u8]) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

fn random(n: usize) -> Result<Vec<u8>, String> {
    let mut b = vec![0u8; n];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b)
}

const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Ember Design</title><body style=\"font:15px system-ui;background:#0c0c0e;color:#f5f5f7;display:grid;place-items:center;height:100vh;margin:0\"><div style=\"text-align:center\"><div style=\"font-size:40px\">&#128293;</div><h2 style=\"margin:8px 0\">MESSAGE</h2><p style=\"color:#999\">You can close this tab and go back to Ember Design.</p></div>";

/// Waits on the loopback listener for Google's redirect and returns its query parameters.
fn wait_for_redirect(listener: &TcpListener, state: &str) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(300);
    loop {
        if Instant::now() > deadline {
            return Err("Sign-in timed out. Try again.".into());
        }
        let (mut stream, _) = match listener.accept() {
            Ok(s) => s,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(120));
                continue;
            }
            Err(e) => return Err(e.to_string()),
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let mut buf = [0u8; 8192];
        let n = stream.read(&mut buf).unwrap_or(0);
        let head = String::from_utf8_lossy(&buf[..n]);
        let path = head.split_whitespace().nth(1).unwrap_or("/").to_string();
        let Ok(url) = url::Url::parse(&format!("http://127.0.0.1{path}")) else { continue };
        let q: std::collections::HashMap<String, String> = url.query_pairs().into_owned().collect();
        if q.get("state").map(String::as_str) != Some(state) {
            // A favicon request or something else: answer and keep waiting.
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }
        let (msg, result) = match (q.get("code"), q.get("error")) {
            (Some(code), _) => ("You're signed in", Ok(code.clone())),
            (_, Some(err)) => ("Sign-in was cancelled", Err(if err == "access_denied" { "Sign-in was cancelled.".to_string() } else { err.clone() })),
            _ => ("Something went wrong", Err("Google sent no code.".to_string())),
        };
        let page = DONE_PAGE.replace("MESSAGE", msg);
        let reply = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", page.len(), page);
        let _ = stream.write_all(reply.as_bytes());
        return result;
    }
}

async fn token_request(form: &[(&str, &str)]) -> Result<Value, String> {
    let res = reqwest::Client::new().post(TOKEN_URL).form(form).send().await.map_err(|e| format!("Couldn't reach Google: {e}"))?;
    let status = res.status();
    let body: Value = res.json().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        let msg = body["error_description"].as_str().or(body["error"].as_str()).unwrap_or("token request failed");
        return Err(if body["error"] == "invalid_grant" { "expired".into() } else { msg.to_string() });
    }
    Ok(body)
}

/// Opens Google's consent page in the browser and waits for the user to finish there.
/// Returns `{access_token, refresh_token, expires_in, id_token}`.
#[tauri::command]
pub async fn google_sign_in(app: tauri::AppHandle, client_id: String, client_secret: String) -> Result<Value, String> {
    use tauri_plugin_opener::OpenerExt;
    let (id, secret) = client(&client_id, &client_secret)?;
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect = format!("http://127.0.0.1:{port}");
    let verifier = b64url(&random(48)?);
    let challenge = b64url(&Sha256::digest(verifier.as_bytes()));
    let state = b64url(&random(16)?);
    let mut url = url::Url::parse(AUTH_URL).map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("client_id", &id)
        .append_pair("redirect_uri", &redirect)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent");
    app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| format!("Couldn't open the browser: {e}"))?;
    let st = state.clone();
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_redirect(&listener, &st)).await.map_err(|e| e.to_string())??;
    let mut form = vec![("code", code.as_str()), ("client_id", id.as_str()), ("redirect_uri", redirect.as_str()), ("grant_type", "authorization_code"), ("code_verifier", verifier.as_str())];
    if !secret.is_empty() {
        form.push(("client_secret", secret.as_str()));
    }
    token_request(&form).await
}

/// A fresh access token from a refresh token: `{access_token, expires_in}`. Fails with
/// "expired" when the user revoked access (sign in again).
#[tauri::command]
pub async fn google_refresh(client_id: String, client_secret: String, refresh_token: String) -> Result<Value, String> {
    let (id, secret) = client(&client_id, &client_secret)?;
    let mut form = vec![("refresh_token", refresh_token.as_str()), ("client_id", id.as_str()), ("grant_type", "refresh_token")];
    if !secret.is_empty() {
        form.push(("client_secret", secret.as_str()));
    }
    token_request(&form).await
}

/// Forgets the grant at Google (best effort; signing out works either way).
#[tauri::command]
pub async fn google_revoke(token: String) -> Result<(), String> {
    let _ = reqwest::Client::new().post("https://oauth2.googleapis.com/revoke").form(&[("token", token.as_str())]).send().await;
    Ok(())
}

/// One Google API call. The request body is the raw invoke body; `x-method`, `x-url`,
/// `x-token` and `x-content-type` headers carry the rest. Only Google API hosts are allowed.
/// Returns the response bytes, or an error "HTTP <status>: <body>".
#[tauri::command]
pub async fn google_fetch(request: tauri::ipc::Request<'_>) -> Result<tauri::ipc::Response, String> {
    let h = request.headers();
    let get = |k: &str| h.get(k).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let (method, url, token, ctype) = (get("x-method"), get("x-url"), get("x-token"), get("x-content-type"));
    let allowed = ["https://www.googleapis.com/", "https://openidconnect.googleapis.com/"];
    if !allowed.iter().any(|a| url.starts_with(a)) {
        return Err(format!("not a Google API address: {url}"));
    }
    let body: Vec<u8> = match request.body() {
        tauri::ipc::InvokeBody::Raw(b) => b.clone(),
        tauri::ipc::InvokeBody::Json(Value::Null) => vec![],
        tauri::ipc::InvokeBody::Json(v) => v.to_string().into_bytes(),
    };
    let m = reqwest::Method::from_bytes(if method.is_empty() { b"GET" } else { method.as_bytes() }).map_err(|e| e.to_string())?;
    let mut rb = reqwest::Client::new().request(m, &url).bearer_auth(token);
    if !ctype.is_empty() {
        rb = rb.header("content-type", ctype);
    }
    if !body.is_empty() {
        rb = rb.body(body);
    }
    let res = rb.send().await.map_err(|e| format!("offline: {e}"))?;
    let status = res.status();
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("HTTP {}: {}", status.as_u16(), String::from_utf8_lossy(&bytes)));
    }
    Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

