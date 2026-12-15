//! Automatische Datensicherung nach jedem Z-Bericht, im Programmordner der Kasse:
//!
//! ```text
//! <Programmordner>\Datensicherung\
//!   Datenbank\Kasse_Z-0007_2026-12-15_18-30.sqlite   komplette Datenbank (Kopie per VACUUM INTO)
//!   Datenbank\Kasse_Z-0007_2026-12-15_18-30.json     dieselben Daten zum Einspielen in der Kasse
//!   Z-Berichte\Z-Bericht-0007_2026-12-15.html          jeder Z-Bericht zum Ansehen und Drucken
//!   Z-Berichte.csv, Bons.csv                           Übersicht aller Z-Berichte und Bons
//! ```
//!
//! Der Ordner bleibt beim Update und beim Deinstallieren stehen (der Uninstaller löscht ihn nicht).

use crate::Db;
use serde::Deserialize;
use std::path::{Component, Path, PathBuf};
use tauri::State;

/// `<Ordner der testkasse.exe>\Datensicherung`
pub fn backup_root() -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let dir = exe.parent().ok_or("Programmordner nicht gefunden.")?.join("Datensicherung");
    Ok(dir)
}

/// Nur einfache relative Pfade unterhalb des Sicherungsordners (kein `..`, kein Laufwerk)
pub fn safe_relative(path: &str) -> Result<PathBuf, String> {
    let p = Path::new(path);
    let ok = !path.is_empty()
        && path.len() <= 200
        && p.components().all(|c| matches!(c, Component::Normal(_)))
        && path.chars().all(|c| c.is_alphanumeric() || "-_. /\\".contains(c));
    if ok {
        Ok(p.to_path_buf())
    } else {
        Err(format!("Ungültiger Dateiname: {path}"))
    }
}

#[derive(Deserialize)]
pub struct BackupFile {
    path: String,
    contents: String,
}

#[tauri::command]
pub fn backup_dir() -> Result<String, String> {
    Ok(backup_root()?.display().to_string())
}

/// Dateinamen, die in einem Unterordner schon liegen (damit alte Z-Berichte nicht jedes Mal neu geschrieben werden)
#[tauri::command]
pub fn backup_existing(sub: String) -> Result<Vec<String>, String> {
    let dir = backup_root()?.join(safe_relative(&sub)?);
    let Ok(entries) = std::fs::read_dir(dir) else { return Ok(vec![]) };
    Ok(entries.filter_map(|e| e.ok()?.file_name().into_string().ok()).collect())
}

/// Datenbank kopieren und die übergebenen Dateien schreiben; liefert den Sicherungsordner
#[tauri::command]
pub fn backup_write(db: State<Db>, db_name: String, files: Vec<BackupFile>) -> Result<String, String> {
    let root = backup_root()?;
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    write_backup(&conn, &root, &db_name, &files)?;
    Ok(root.display().to_string())
}

pub fn write_backup(conn: &rusqlite::Connection, root: &Path, db_name: &str, files: &[BackupFile]) -> Result<(), String> {
    let name = safe_relative(db_name)?;
    if name.components().count() != 1 {
        return Err("Ungültiger Name für die Sicherung.".into());
    }
    let db_dir = root.join("Datenbank");
    std::fs::create_dir_all(&db_dir).map_err(|e| format!("Ordner {} konnte nicht angelegt werden: {e}", db_dir.display()))?;
    let target = db_dir.join(format!("{db_name}.sqlite"));
    if target.exists() {
        std::fs::remove_file(&target).map_err(|e| e.to_string())?;
    }
    conn.execute("VACUUM INTO ?1", [target.to_string_lossy()]).map_err(|e| format!("Datenbank konnte nicht gesichert werden: {e}"))?;
    for f in files {
        let path = root.join(safe_relative(&f.path)?);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(&path, &f.contents).map_err(|e| format!("{} konnte nicht gespeichert werden: {e}", path.display()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nur_sichere_pfade() {
        assert!(safe_relative("Z-Berichte/Z-Bericht-0001_2026-12-15.html").is_ok());
        assert!(safe_relative("Bons.csv").is_ok());
        assert!(safe_relative("../boese.txt").is_err());
        assert!(safe_relative("/etc/passwd").is_err());
        assert!(safe_relative("C:\\Windows\\x").is_err());
        assert!(safe_relative("").is_err());
    }

    #[test]
    fn sicherung_schreibt_datenbank_und_dateien() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::init_db(&conn).unwrap();
        conn.execute("INSERT INTO settings (key, value) VALUES ('test', 'ja')", []).unwrap();
        let root = std::env::temp_dir().join(format!("kasse-sicherung-{}", std::process::id()));
        let files = vec![BackupFile { path: "Z-Berichte/Z-Bericht-0001.html".into(), contents: "<html>Z</html>".into() }];
        write_backup(&conn, &root, "Kasse_Z-0001", &files).unwrap();
        let copy = rusqlite::Connection::open(root.join("Datenbank/Kasse_Z-0001.sqlite")).unwrap();
        let v: String = copy.query_row("SELECT value FROM settings WHERE key = 'test'", [], |r| r.get(0)).unwrap();
        assert_eq!(v, "ja");
        drop(copy);
        assert_eq!(std::fs::read_to_string(root.join("Z-Berichte/Z-Bericht-0001.html")).unwrap(), "<html>Z</html>");
        assert!(write_backup(&conn, &root, "../x", &[]).is_err());
        let _ = std::fs::remove_dir_all(root);
    }
}
