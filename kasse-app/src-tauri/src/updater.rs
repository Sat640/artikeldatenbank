//! Update über GitHub-Releases: neueste Version prüfen, Installer herunterladen (mit SHA-256-Prüfung)
//! und im Update-Modus starten. Die Daten in %APPDATA% bleiben dabei unverändert.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const LATEST_URL: &str = "https://api.github.com/repos/Sat640/artikeldatenbank/releases/latest";
/// Nur Installer aus den Releases dieses Repositorys werden geladen
const DOWNLOAD_PREFIX: &str = "https://github.com/Sat640/artikeldatenbank/releases/download/kasse-v";
const ASSET_NAME: &str = "Testkasse-Setup.exe";
const MAX_SIZE: u64 = 400 * 1024 * 1024;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct UpdateInfo {
    pub version: String,
    pub current: String,
    pub url: String,
    pub sha256: Option<String>,
    pub size: u64,
    pub notes: String,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    digest: Option<String>,
}

/// "kasse-v0.10.2", "v1.2" oder "1.2.3-beta" → (0, 10, 2) usw.
pub fn parse_version(s: &str) -> Option<(u64, u64, u64)> {
    let s = s.trim().trim_start_matches("kasse-").trim_start_matches('v');
    let core = s.split(['-', '+']).next()?;
    let mut parts = core.split('.').map(|p| p.parse::<u64>().ok());
    let major = parts.next()??;
    let minor = parts.next().unwrap_or(Some(0))?;
    let patch = parts.next().unwrap_or(Some(0))?;
    Some((major, minor, patch))
}

/// Wertet die Antwort der GitHub-API aus: Gibt es eine neuere Version mit Installer?
pub fn pick_update(json: &str, current: &str) -> Result<Option<UpdateInfo>, String> {
    let rel: Release = serde_json::from_str(json).map_err(|e| format!("Antwort von GitHub nicht lesbar: {e}"))?;
    if rel.draft || rel.prerelease {
        return Ok(None);
    }
    let (Some(latest), Some(installed)) = (parse_version(&rel.tag_name), parse_version(current)) else {
        return Ok(None);
    };
    if latest <= installed {
        return Ok(None);
    }
    let Some(asset) = rel.assets.iter().find(|a| a.name == ASSET_NAME) else {
        return Ok(None);
    };
    if !asset.browser_download_url.starts_with(DOWNLOAD_PREFIX) {
        return Ok(None);
    }
    let sha256 = asset
        .digest
        .as_deref()
        .and_then(|d| d.strip_prefix("sha256:"))
        .filter(|h| h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit()))
        .map(|h| h.to_ascii_lowercase());
    Ok(Some(UpdateInfo {
        version: format!("{}.{}.{}", latest.0, latest.1, latest.2),
        current: current.to_string(),
        url: asset.browser_download_url.clone(),
        sha256,
        size: asset.size,
        notes: rel.body.unwrap_or_default(),
    }))
}

fn agent(timeout: Duration) -> ureq::Agent {
    let tls = ureq::tls::TlsConfig::builder().root_certs(ureq::tls::RootCerts::PlatformVerifier).build();
    let config = ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_global(Some(timeout))
        .user_agent("Testkasse-Updater")
        .build();
    ureq::Agent::new_with_config(config)
}

pub fn check_blocking(current: &str) -> Result<Option<UpdateInfo>, String> {
    let mut res = agent(Duration::from_secs(20))
        .get(LATEST_URL)
        .header("Accept", "application/vnd.github+json")
        .call()
        .map_err(|e| format!("Update-Prüfung fehlgeschlagen: {e}"))?;
    let json = res.body_mut().with_config().limit(5 * 1024 * 1024).read_to_string().map_err(|e| e.to_string())?;
    pick_update(&json, current)
}

/// Lädt den Installer in den Temp-Ordner, prüft Größe und SHA-256 und liefert den Pfad
fn download_blocking(url: &str, sha256: Option<&str>, version: &str, progress: impl Fn(u64, u64)) -> Result<PathBuf, String> {
    if !url.starts_with(DOWNLOAD_PREFIX) || !url.ends_with(".exe") {
        return Err("Ungültige Download-Adresse.".into());
    }
    if parse_version(version).is_none() || !version.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return Err("Ungültige Versionsnummer.".into());
    }
    let mut res = agent(Duration::from_secs(30 * 60)).get(url).call().map_err(|e| format!("Download fehlgeschlagen: {e}"))?;
    let total = res.body().content_length().unwrap_or(0);
    let path = std::env::temp_dir().join(format!("Testkasse-Update-{version}.exe"));
    let mut file = std::fs::File::create(&path).map_err(|e| format!("Datei konnte nicht angelegt werden: {e}"))?;
    let mut reader = res.body_mut().with_config().limit(MAX_SIZE).reader();
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    let (mut done, mut last_emit) = (0u64, 0u64);
    loop {
        let n = reader.read(&mut buf).map_err(|e| format!("Download abgebrochen: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        file.write_all(&buf[..n]).map_err(|e| format!("Datei konnte nicht geschrieben werden: {e}"))?;
        done += n as u64;
        if done - last_emit >= 256 * 1024 {
            last_emit = done;
            progress(done, total);
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    progress(done, total.max(done));
    if total > 0 && done != total {
        let _ = std::fs::remove_file(&path);
        return Err("Download unvollständig. Bitte erneut versuchen.".into());
    }
    if let Some(expected) = sha256 {
        let got = format!("{:x}", hasher.finalize());
        if !got.eq_ignore_ascii_case(expected) {
            let _ = std::fs::remove_file(&path);
            return Err("Die heruntergeladene Datei ist beschädigt (Prüfsumme stimmt nicht). Bitte erneut versuchen.".into());
        }
    }
    Ok(path)
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || check_blocking(&current)).await.map_err(|e| e.to_string())?
}

/// Installer laden und im Update-Modus starten (/P = mit Fortschrittsanzeige ohne Rückfragen,
/// /R = Kasse danach wieder starten, /UPDATE = Update einer bestehenden Installation).
/// Danach beendet sich die Kasse, damit der Installer die Programmdatei ersetzen kann.
#[tauri::command]
pub async fn update_install(app: AppHandle, url: String, sha256: Option<String>, version: String) -> Result<(), String> {
    let a = app.clone();
    let path = tauri::async_runtime::spawn_blocking(move || {
        download_blocking(&url, sha256.as_deref(), &version, |done, total| {
            let _ = a.emit("update-progress", (done, total));
        })
    })
        .await
        .map_err(|e| e.to_string())??;
    if !cfg!(windows) {
        return Err(format!("Installieren geht nur unter Windows (Datei liegt unter {}).", path.display()));
    }
    std::process::Command::new(&path)
        .args(["/P", "/R", "/UPDATE"])
        .spawn()
        .map_err(|e| format!("Installer konnte nicht gestartet werden: {e}"))?;
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(800));
        app.exit(0);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const RELEASE: &str = r#"{
      "tag_name": "kasse-v0.10.0", "draft": false, "prerelease": false, "body": "Neu: Updates",
      "assets": [
        {"name": "Testkasse_0.10.0_x64-setup.exe", "browser_download_url": "https://github.com/Sat640/artikeldatenbank/releases/download/kasse-v0.10.0/Testkasse_0.10.0_x64-setup.exe", "size": 5, "digest": null},
        {"name": "Testkasse-Setup.exe", "browser_download_url": "https://github.com/Sat640/artikeldatenbank/releases/download/kasse-v0.10.0/Testkasse-Setup.exe", "size": 4321,
         "digest": "sha256:ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef0123456789"}
      ]
    }"#;

    #[test]
    fn versionen_vergleichen() {
        assert_eq!(parse_version("kasse-v0.10.2"), Some((0, 10, 2)));
        assert_eq!(parse_version("v1.2"), Some((1, 2, 0)));
        assert_eq!(parse_version("0.9.0"), Some((0, 9, 0)));
        assert_eq!(parse_version("1.0.0-beta.1"), Some((1, 0, 0)));
        assert_eq!(parse_version("kaputt"), None);
        assert!(parse_version("0.10.0") > parse_version("0.9.9"), "0.10 ist neuer als 0.9");
    }

    #[test]
    fn neuere_version_wird_gefunden() {
        let u = pick_update(RELEASE, "0.9.0").unwrap().unwrap();
        assert_eq!(u.version, "0.10.0");
        assert_eq!(u.current, "0.9.0");
        assert!(u.url.ends_with("/kasse-v0.10.0/Testkasse-Setup.exe"));
        assert_eq!(u.sha256.as_deref(), Some("abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789"));
        assert_eq!(u.size, 4321);
        assert_eq!(u.notes, "Neu: Updates");
    }

    #[test]
    fn kein_update_bei_gleicher_oder_neuerer_version() {
        assert_eq!(pick_update(RELEASE, "0.10.0").unwrap(), None);
        assert_eq!(pick_update(RELEASE, "0.11.0").unwrap(), None);
        let vorab = RELEASE.replace("\"prerelease\": false", "\"prerelease\": true");
        assert_eq!(pick_update(&vorab, "0.9.0").unwrap(), None);
    }

    #[test]
    fn nur_installer_aus_diesem_repository() {
        let fremd = RELEASE.replace("https://github.com/Sat640/artikeldatenbank/releases/download/kasse-v0.10.0/Testkasse-Setup.exe", "https://example.com/Testkasse-Setup.exe");
        assert_eq!(pick_update(&fremd, "0.9.0").unwrap(), None);
        assert!(pick_update("kein json", "0.9.0").is_err());
    }

    /// Echte Abfrage bei GitHub: `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn github_antwortet() {
        let u = check_blocking("0.0.1").unwrap().expect("es gibt ein Release");
        println!("{u:?}");
        assert!(u.url.ends_with("/Testkasse-Setup.exe"));
        let path = download_blocking(&u.url, u.sha256.as_deref(), &u.version, |_, _| {}).unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().len(), u.size);
        // falsche Prüfsumme → Fehler, Datei wird entfernt
        let falsch = "0".repeat(64);
        assert!(download_blocking(&u.url, Some(&falsch), &u.version, |_, _| {}).is_err());
        assert!(!path.exists());
        // fremde Adressen werden abgelehnt
        assert!(download_blocking("https://example.com/x.exe", None, "1.0.0", |_, _| {}).is_err());
    }
}
