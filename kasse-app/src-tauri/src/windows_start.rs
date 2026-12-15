//! Freischaltung, Autostart mit Windows und hohe Prozess-Priorität.
//!
//! Freischaltung: Datei `freischaltung` im App-Datenordner. Der Installer schreibt sie nach richtiger
//! Passworteingabe, sonst fragt die Kasse beim ersten Start nach dem Passwort (geprüft in der Oberfläche).
//! Autostart: Eintrag `Testkasse` unter HKCU\…\Run. Ist er abgeschaltet, liegt die Datei
//! `autostart-aus` im Datenordner, damit ein Update ihn nicht wieder einschaltet.

use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const ACTIVATION_FILE: &str = "freischaltung";
const AUTOSTART_OFF_FILE: &str = "autostart-aus";
#[cfg(windows)]
const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(windows)]
const RUN_VALUE: &str = "Testkasse";

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Inhalt der Freischaltungsdatei (Prüfwert), leer wenn nicht freigeschaltet
#[tauri::command]
pub fn activation_read(app: AppHandle) -> Result<String, String> {
    let path = data_dir(&app)?.join(ACTIVATION_FILE);
    Ok(std::fs::read_to_string(path).map(|s| s.trim().to_string()).unwrap_or_default())
}

#[tauri::command]
pub fn activation_write(app: AppHandle, value: String) -> Result<(), String> {
    if value.len() != 64 || !value.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Ungültiger Prüfwert.".into());
    }
    std::fs::write(data_dir(&app)?.join(ACTIVATION_FILE), value).map_err(|e| e.to_string())
}

/// Startet die Kasse mit Windows? (`None` = nicht unter Windows)
#[tauri::command]
pub fn autostart_get() -> Option<bool> {
    #[cfg(windows)]
    {
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};
        let run = RegKey::predef(HKEY_CURRENT_USER).open_subkey(RUN_KEY).ok()?;
        Some(run.get_value::<String, _>(RUN_VALUE).is_ok())
    }
    #[cfg(not(windows))]
    None
}

#[tauri::command]
pub fn autostart_set(app: AppHandle, on: bool) -> Result<(), String> {
    let flag = data_dir(&app)?.join(AUTOSTART_OFF_FILE);
    #[cfg(windows)]
    {
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};
        let (run, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(RUN_KEY).map_err(|e| e.to_string())?;
        if on {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            run.set_value(RUN_VALUE, &format!("\"{}\"", exe.display())).map_err(|e| e.to_string())?;
        } else {
            match run.delete_value(RUN_VALUE) {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(e.to_string()),
            }
        }
    }
    #[cfg(not(windows))]
    if !cfg!(test) {
        return Err("Autostart gibt es nur unter Windows.".into());
    }
    if on {
        let _ = std::fs::remove_file(&flag);
        Ok(())
    } else {
        std::fs::write(&flag, "1").map_err(|e| e.to_string())
    }
}

/// Kasse mit hoher Priorität laufen lassen (flüssig auch neben anderen Programmen)
pub fn raise_priority() {
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentProcess() -> isize;
            fn SetPriorityClass(process: isize, class: u32) -> i32;
        }
        const HIGH_PRIORITY_CLASS: u32 = 0x0000_0080;
        // SAFETY: Pseudo-Handle des eigenen Prozesses, keine Zeiger
        unsafe {
            SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
        }
    }
}
