#![cfg(desktop)]

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tokio_tungstenite::tungstenite::Message;

static ACTIVE_LOGIN_PIDS: OnceLock<Mutex<HashMap<String, u32>>> = OnceLock::new();

fn active_login_pids() -> &'static Mutex<HashMap<String, u32>> {
  ACTIVE_LOGIN_PIDS.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn register_login_pid(uuid: &str, pid: u32) {
  if let Ok(mut map) = active_login_pids().lock() {
    map.insert(uuid.to_string(), pid);
  }
}

pub fn unregister_login_pid(uuid: &str) {
  if let Ok(mut map) = active_login_pids().lock() {
    map.remove(uuid);
  }
}

pub fn kill_login_process_for_uuid(uuid: &str) {
  let pid_opt = active_login_pids()
    .lock()
    .ok()
    .and_then(|mut map| map.remove(uuid));
  if let Some(pid) = pid_opt {
    terminate_pid(pid);
  }
}

fn terminate_pid(pid: u32) {
  #[cfg(unix)]
  {
    let _ = Command::new("/bin/kill")
      .arg("-TERM")
      .arg(pid.to_string())
      .stdout(Stdio::null())
      .stderr(Stdio::null())
      .status();
  }
  #[cfg(windows)]
  {
    let _ = Command::new("taskkill")
      .args(["/PID", &pid.to_string(), "/T", "/F"])
      .stdout(Stdio::null())
      .stderr(Stdio::null())
      .status();
  }
}

pub fn find_chromium_binary() -> Option<(String, PathBuf)> {
  #[cfg(target_os = "macos")]
  {
    let home = std::env::var("HOME").unwrap_or_default();
    let candidates: &[(&str, &str)] = &[
      ("Google Chrome", "Google Chrome.app/Contents/MacOS/Google Chrome"),
      ("Brave Browser", "Brave Browser.app/Contents/MacOS/Brave Browser"),
      ("Microsoft Edge", "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
      ("Chromium", "Chromium.app/Contents/MacOS/Chromium"),
      ("Vivaldi", "Vivaldi.app/Contents/MacOS/Vivaldi"),
      ("Arc", "Arc.app/Contents/MacOS/Arc"),
    ];
    for (display, rel) in candidates {
      let sys = PathBuf::from("/Applications").join(rel);
      if sys.exists() {
        return Some(((*display).to_string(), sys));
      }
      if !home.is_empty() {
        let user = PathBuf::from(&home).join("Applications").join(rel);
        if user.exists() {
          return Some(((*display).to_string(), user));
        }
      }
    }
    None
  }

  #[cfg(windows)]
  {
    let pf = std::env::var("PROGRAMFILES").unwrap_or_default();
    let pf86 = std::env::var("PROGRAMFILES(X86)").unwrap_or_default();
    let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let candidates: &[(&str, &str)] = &[
      ("Google Chrome", "Google\\Chrome\\Application\\chrome.exe"),
      ("Brave Browser", "BraveSoftware\\Brave-Browser\\Application\\brave.exe"),
      ("Microsoft Edge", "Microsoft\\Edge\\Application\\msedge.exe"),
    ];
    for base in [pf, pf86, local] {
      if base.is_empty() {
        continue;
      }
      for (display, rel) in candidates {
        let p = PathBuf::from(&base).join(rel);
        if p.exists() {
          return Some(((*display).to_string(), p));
        }
      }
    }
    None
  }

  #[cfg(all(not(target_os = "macos"), not(windows)))]
  {
    let candidates: &[(&str, &str)] = &[
      ("Google Chrome", "/usr/bin/google-chrome"),
      ("Google Chrome", "/usr/bin/google-chrome-stable"),
      ("Brave Browser", "/usr/bin/brave-browser"),
      ("Chromium", "/usr/bin/chromium"),
      ("Chromium", "/usr/bin/chromium-browser"),
    ];
    for (display, path) in candidates {
      let p = PathBuf::from(path);
      if p.exists() {
        return Some(((*display).to_string(), p));
      }
    }
    None
  }
}

fn pick_free_local_port() -> Result<u16, String> {
  let listener =
    TcpListener::bind("127.0.0.1:0").map_err(|e| format!("Gagal mengalokasikan port lokal: {e}"))?;
  let port = listener
    .local_addr()
    .map_err(|e| format!("Gagal membaca port lokal: {e}"))?
    .port();
  drop(listener);
  Ok(port)
}

pub struct SpawnedChromium {
  pub child: Child,
  pub cdp_port: u16,
  pub browser_name: String,
  pub used_proxy: bool,
  pub used_timezone: Option<String>,
}

pub fn spawn_isolated_chromium(
  profile_dir: &Path,
  target_url: &str,
  effective_proxy: Option<&url::Url>,
  timezone: Option<&str>,
  app_mode: bool,
) -> Result<SpawnedChromium, String> {
  let (browser_name, bin_path) = find_chromium_binary().ok_or_else(|| {
    "Belum ditemukan Google Chrome atau Brave Browser di MacBook Anda. Silakan instal Google Chrome atau Brave Browser terlebih dahulu agar fitur Login Otomatis & Browser Terisolasi bisa berjalan."
      .to_string()
  })?;

  let chromium_profile_dir = profile_dir.join("chromium");
  std::fs::create_dir_all(&chromium_profile_dir)
    .map_err(|e| format!("Gagal membuat folder profil Chromium terisolasi: {e}"))?;

  let cdp_port = pick_free_local_port()?;

  let mut cmd = Command::new(&bin_path);
  cmd
    .arg(format!("--user-data-dir={}", chromium_profile_dir.display()))
    .arg(format!("--remote-debugging-port={cdp_port}"))
    .arg("--remote-allow-origins=*")
    .arg("--no-first-run")
    .arg("--no-default-browser-check")
    .arg("--disable-sync")
    .arg("--new-window");

  let mut used_proxy = false;
  if let Some(upstream) = effective_proxy {
    let local_bridge = crate::proxy_bridge::resolve_local_http_proxy(upstream)?;
    cmd
      .arg(format!("--proxy-server={}", local_bridge.as_str().trim_end_matches('/')))
      .arg("--proxy-bypass-list=127.0.0.1,localhost");
    used_proxy = true;
  }

  let clean_tz = timezone
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .map(ToString::to_string);
  if let Some(ref tz) = clean_tz {
    cmd.env("TZ", tz);
  }

  if app_mode {
    cmd.arg(format!("--app={target_url}"));
  } else {
    cmd.arg(target_url);
  }

  cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());

  let child = cmd
    .spawn()
    .map_err(|e| format!("Gagal menjalankan {browser_name}: {e}"))?;

  Ok(SpawnedChromium {
    child,
    cdp_port,
    browser_name,
    used_proxy,
    used_timezone: clean_tz,
  })
}

fn build_local_cdp_http_client() -> Result<reqwest::Client, String> {
  reqwest::Client::builder()
    .no_proxy()
    .timeout(Duration::from_secs(4))
    .build()
    .map_err(|e| format!("Gagal membuat CDP HTTP client: {e}"))
}

async fn fetch_cdp_targets(port: u16) -> Result<Vec<Value>, String> {
  let client = build_local_cdp_http_client()?;
  let resp = client
    .get(format!("http://127.0.0.1:{port}/json/list"))
    .send()
    .await
    .map_err(|e| format!("CDP target belum siap: {e}"))?;
  resp
    .json::<Vec<Value>>()
    .await
    .map_err(|e| format!("Gagal parsing CDP target list: {e}"))
}

async fn fetch_cdp_browser_ws(port: u16) -> Option<String> {
  let client = build_local_cdp_http_client().ok()?;
  let resp = client
    .get(format!("http://127.0.0.1:{port}/json/version"))
    .send()
    .await
    .ok()?;
  let val = resp.json::<Value>().await.ok()?;
  val
    .get("webSocketDebuggerUrl")
    .and_then(|v| v.as_str())
    .map(ToString::to_string)
}

async fn cdp_send_command(ws_url: &str, method: &str, params: Value) -> Result<Value, String> {
  let (mut ws, _) = tokio::time::timeout(
    Duration::from_secs(4),
    tokio_tungstenite::connect_async(ws_url),
  )
  .await
  .map_err(|_| "Timeout koneksi CDP WebSocket".to_string())?
  .map_err(|e| format!("Gagal koneksi CDP WebSocket: {e}"))?;

  let req = json!({
    "id": 1,
    "method": method,
    "params": params
  });
  ws.send(Message::Text(req.to_string().into()))
    .await
    .map_err(|e| format!("Gagal kirim perintah CDP {method}: {e}"))?;

  let res = tokio::time::timeout(Duration::from_secs(5), async {
    while let Some(frame) = ws.next().await {
      let msg = frame.map_err(|e| format!("CDP read error: {e}"))?;
      if let Message::Text(txt) = msg {
        if let Ok(v) = serde_json::from_str::<Value>(&txt) {
          if v.get("id").and_then(|id| id.as_u64()) == Some(1) {
            if let Some(err) = v.get("error") {
              return Err(format!("CDP {method} error: {err}"));
            }
            return Ok(v.get("result").cloned().unwrap_or(Value::Null));
          }
        }
      }
    }
    Err(format!("CDP {method} ditutup sebelum membalas"))
  })
  .await
  .map_err(|_| format!("Timeout menunggu balasan CDP {method}"))?;

  let _ = ws.close(None).await;
  res
}

pub async fn apply_cdp_timezone_override(port: u16, timezone: &str) {
  let clean_tz = timezone.trim();
  if clean_tz.is_empty() {
    return;
  }
  let Ok(targets) = fetch_cdp_targets(port).await else {
    return;
  };
  for target in targets {
    let t_type = target.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if t_type != "page" {
      continue;
    }
    if let Some(ws_url) = target.get("webSocketDebuggerUrl").and_then(|v| v.as_str()) {
      let _ = cdp_send_command(
        ws_url,
        "Emulation.setTimezoneOverride",
        json!({ "timezoneId": clean_tz }),
      )
      .await;
    }
  }
}

pub async fn fetch_cdp_cookies(port: u16) -> Result<Vec<Value>, String> {
  // Strategy 1: Browser target -> Storage.getCookies (works even if page is navigating)
  if let Some(browser_ws) = fetch_cdp_browser_ws(port).await {
    if let Ok(res) = cdp_send_command(&browser_ws, "Storage.getCookies", json!({})).await {
      if let Some(arr) = res.get("cookies").and_then(|v| v.as_array()) {
        if !arr.is_empty() {
          return Ok(arr.clone());
        }
      }
    }
  }

  // Strategy 2: First page target -> Network.getAllCookies (universal fallback across Chromium versions)
  let targets = fetch_cdp_targets(port).await?;
  for target in targets {
    let t_type = target.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if t_type != "page" {
      continue;
    }
    if let Some(ws_url) = target.get("webSocketDebuggerUrl").and_then(|v| v.as_str()) {
      if let Ok(res) = cdp_send_command(ws_url, "Network.getAllCookies", json!({})).await {
        if let Some(arr) = res.get("cookies").and_then(|v| v.as_array()) {
          return Ok(arr.clone());
        }
      }
    }
  }

  Ok(Vec::new())
}

pub fn filter_and_format_domain_cookies(
  raw_cdp_cookies: &[Value],
  allowed_domains: &[&str],
) -> (String, String, usize) {
  let mut header_parts: Vec<String> = Vec::new();
  let mut json_items: Vec<Value> = Vec::new();

  for c in raw_cdp_cookies {
    let name = c.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
    let value = c.get("value").and_then(|v| v.as_str()).unwrap_or("");
    let domain = c.get("domain").and_then(|v| v.as_str()).unwrap_or("").trim();
    if name.is_empty() || domain.is_empty() {
      continue;
    }
    let dom_low = domain.trim_start_matches('.').to_ascii_lowercase();
    let is_public_two_label = matches!(
      dom_low.as_str(),
      "co.id" | "co.uk" | "co.jp" | "com.cn" | "com.my" | "com.sg" | "com.tw" | "com.au" | "com.br"
    );
    let matched = allowed_domains.iter().any(|allowed| {
      let a = allowed.trim_start_matches('.').to_ascii_lowercase();
      dom_low == a
        || dom_low.ends_with(&format!(".{a}"))
        || (dom_low.contains('.') && !is_public_two_label && a.ends_with(&format!(".{dom_low}")))
    });
    if !matched {
      continue;
    }
    header_parts.push(format!("{name}={value}"));

    let path = c.get("path").and_then(|v| v.as_str()).unwrap_or("/");
    let secure = c.get("secure").and_then(|v| v.as_bool()).unwrap_or(false);
    let http_only = c.get("httpOnly").and_then(|v| v.as_bool()).unwrap_or(false);
    let same_site = c
      .get("sameSite")
      .and_then(|v| v.as_str())
      .map(|s| s.to_ascii_lowercase());
    let expires = c
      .get("expires")
      .and_then(|v| v.as_f64())
      .filter(|&e| e > 1_000_000_000.0);

    let mut obj = serde_json::Map::new();
    obj.insert("name".to_string(), json!(name));
    obj.insert("value".to_string(), json!(value));
    obj.insert("domain".to_string(), json!(domain));
    obj.insert("path".to_string(), json!(path));
    obj.insert("secure".to_string(), json!(secure));
    obj.insert("httpOnly".to_string(), json!(http_only));
    if let Some(ss) = same_site {
      obj.insert("sameSite".to_string(), json!(ss));
    }
    if let Some(exp) = expires {
      obj.insert("expirationDate".to_string(), json!(exp));
    }
    json_items.push(Value::Object(obj));
  }

  let count = json_items.len();
  let header = header_parts.join("; ");
  let json_str = serde_json::to_string(&json_items).unwrap_or_else(|_| "[]".to_string());
  (header, json_str, count)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn filter_domain_cookies_matches_exact_subdomain_and_parent() {
    let raw = vec![
      json!({"name": "sid", "value": "abc", "domain": ".muse.ai", "httpOnly": true, "secure": true}),
      json!({"name": "api_tok", "value": "123", "domain": "api.muse.ai"}),
      json!({"name": "SAPISID", "value": "g1", "domain": ".google.com", "secure": true}),
      json!({"name": "bad", "value": "x", "domain": ".co.id"}),
      json!({"name": "other", "value": "z", "domain": ".example.org"}),
    ];

    let (muse_hdr, _, muse_cnt) =
      filter_and_format_domain_cookies(&raw, &["muse.ai"]);
    assert_eq!(muse_cnt, 2);
    assert!(muse_hdr.contains("sid=abc"));
    assert!(muse_hdr.contains("api_tok=123"));

    let (gem_hdr, _, gem_cnt) =
      filter_and_format_domain_cookies(&raw, &["gemini.google.com", "seller.shopee.co.id"]);
    assert_eq!(gem_cnt, 1);
    assert_eq!(gem_hdr, "SAPISID=g1");
  }
}

