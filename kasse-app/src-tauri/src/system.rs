//! PC neu starten oder herunterfahren (Knöpfe auf dem Sperrbildschirm)

use std::time::Duration;
use tauri::AppHandle;

/// Argumente für Windows `shutdown.exe`: sofort (/t 0), Programme werden normal beendet
pub fn shutdown_args(action: &str) -> Result<[&'static str; 3], String> {
    match action {
        "neustart" => Ok(["/r", "/t", "0"]),
        "herunterfahren" => Ok(["/s", "/t", "0"]),
        _ => Err("Unbekannte Aktion.".into()),
    }
}

#[tauri::command]
pub fn system_power(app: AppHandle, action: String) -> Result<(), String> {
    let args = shutdown_args(&action)?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("shutdown")
            .args(args)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Windows-Befehl konnte nicht gestartet werden: {e}"))?;
        // Kasse sauber beenden (Datenbank schließen), bevor Windows herunterfährt
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(500));
            app.exit(0);
        });
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = (app, args, Duration::ZERO);
        Err("Neu starten und Herunterfahren gehen nur unter Windows.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn befehle_fuer_windows() {
        assert_eq!(shutdown_args("neustart").unwrap(), ["/r", "/t", "0"]);
        assert_eq!(shutdown_args("herunterfahren").unwrap(), ["/s", "/t", "0"]);
        assert!(shutdown_args("format c:").is_err());
    }
}
