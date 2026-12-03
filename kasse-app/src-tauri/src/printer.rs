//! Direktdruck auf den Bondrucker: Rohdaten (ESC/POS) über die Windows-Druckwarteschlange,
//! ohne Druckdialog. Auf Linux kann ein Gerätepfad (z. B. /dev/usb/lp0) angegeben werden.

#[cfg(windows)]
mod win {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    #[repr(C)]
    struct DocInfo1W {
        doc_name: *const u16,
        output_file: *const u16,
        datatype: *const u16,
    }

    #[repr(C)]
    #[allow(dead_code)]
    struct PrinterInfo4W {
        printer_name: *const u16,
        server_name: *const u16,
        attributes: u32,
    }

    #[link(name = "winspool")]
    extern "system" {
        fn OpenPrinterW(name: *const u16, handle: *mut *mut c_void, defaults: *const c_void) -> i32;
        fn ClosePrinter(h: *mut c_void) -> i32;
        fn StartDocPrinterW(h: *mut c_void, level: u32, info: *const DocInfo1W) -> u32;
        fn EndDocPrinter(h: *mut c_void) -> i32;
        fn StartPagePrinter(h: *mut c_void) -> i32;
        fn EndPagePrinter(h: *mut c_void) -> i32;
        fn WritePrinter(h: *mut c_void, buf: *const c_void, len: u32, written: *mut u32) -> i32;
        fn EnumPrintersW(flags: u32, name: *const u16, level: u32, buf: *mut u8, cb: u32, needed: *mut u32, returned: *mut u32) -> i32;
        fn GetDefaultPrinterW(buf: *mut u16, len: *mut u32) -> i32;
    }

    const PRINTER_ENUM_LOCAL: u32 = 2;
    const PRINTER_ENUM_CONNECTIONS: u32 = 4;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn from_wide(p: *const u16) -> String {
        if p.is_null() {
            return String::new();
        }
        let mut n = 0;
        while *p.add(n) != 0 {
            n += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(p, n))
    }

    pub fn list() -> Result<Vec<String>, String> {
        unsafe {
            let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
            let (mut needed, mut count) = (0u32, 0u32);
            EnumPrintersW(flags, null(), 4, null_mut(), 0, &mut needed, &mut count);
            if needed == 0 {
                return Ok(vec![]);
            }
            // u64-Puffer für korrekte Ausrichtung der Strukturen
            let mut buf = vec![0u64; (needed as usize + 7) / 8];
            if EnumPrintersW(flags, null(), 4, buf.as_mut_ptr() as *mut u8, needed, &mut needed, &mut count) == 0 {
                return Err(format!("Drucker konnten nicht gelesen werden ({})", std::io::Error::last_os_error()));
            }
            let infos = std::slice::from_raw_parts(buf.as_ptr() as *const PrinterInfo4W, count as usize);
            Ok(infos.iter().map(|i| from_wide(i.printer_name)).filter(|n| !n.is_empty()).collect())
        }
    }

    pub fn default_printer() -> Option<String> {
        unsafe {
            let mut len = 0u32;
            GetDefaultPrinterW(null_mut(), &mut len);
            if len == 0 {
                return None;
            }
            let mut buf = vec![0u16; len as usize];
            if GetDefaultPrinterW(buf.as_mut_ptr(), &mut len) == 0 {
                return None;
            }
            Some(from_wide(buf.as_ptr()))
        }
    }

    pub fn print_raw(printer: &str, data: &[u8]) -> Result<(), String> {
        let err = |what: &str| format!("{what} ({})", std::io::Error::last_os_error());
        unsafe {
            let name = wide(printer);
            let mut h: *mut c_void = null_mut();
            if OpenPrinterW(name.as_ptr(), &mut h, null()) == 0 || h.is_null() {
                return Err(err(&format!("Drucker „{printer}“ nicht gefunden")));
            }
            let doc = wide("Kassenbon");
            let raw = wide("RAW");
            let info = DocInfo1W { doc_name: doc.as_ptr(), output_file: null(), datatype: raw.as_ptr() };
            let result = (|| {
                if StartDocPrinterW(h, 1, &info) == 0 {
                    return Err(err("Druckauftrag konnte nicht gestartet werden"));
                }
                let ok = StartPagePrinter(h) != 0 && {
                    let mut written = 0u32;
                    WritePrinter(h, data.as_ptr() as *const c_void, data.len() as u32, &mut written) != 0 && written as usize == data.len()
                };
                let page_err = if ok { None } else { Some(err("Daten konnten nicht an den Drucker gesendet werden")) };
                EndPagePrinter(h);
                EndDocPrinter(h);
                page_err.map_or(Ok(()), Err)
            })();
            ClosePrinter(h);
            result
        }
    }
}

#[cfg(not(windows))]
mod other {
    use std::io::Write;

    pub fn list() -> Result<Vec<String>, String> {
        let mut out = vec![];
        for dir in ["/dev/usb", "/dev"] {
            if let Ok(rd) = std::fs::read_dir(dir) {
                for e in rd.flatten() {
                    let n = e.file_name().to_string_lossy().to_string();
                    if n.starts_with("lp") {
                        out.push(format!("{dir}/{n}"));
                    }
                }
            }
        }
        out.sort();
        Ok(out)
    }

    pub fn default_printer() -> Option<String> {
        None
    }

    /// Ohne Windows: Rohdaten an ein Gerät bzw. in eine Datei schreiben (angehängt)
    pub fn print_raw(printer: &str, data: &[u8]) -> Result<(), String> {
        if !printer.starts_with('/') {
            return Err("Bitte den Pfad des Druckers angeben (z. B. /dev/usb/lp0).".into());
        }
        let mut f = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(printer)
            .map_err(|e| format!("Drucker „{printer}“ nicht erreichbar: {e}"))?;
        f.write_all(data).map_err(|e| format!("Druck fehlgeschlagen: {e}"))
    }
}

#[cfg(not(windows))]
use other as imp;
#[cfg(windows)]
use win as imp;

#[derive(serde::Serialize)]
pub struct Printers {
    printers: Vec<String>,
    default: Option<String>,
}

#[tauri::command]
pub async fn list_printers() -> Result<Printers, String> {
    Ok(Printers { printers: imp::list()?, default: imp::default_printer() })
}

#[tauri::command]
pub async fn print_raw(printer: String, data: Vec<u8>) -> Result<(), String> {
    let printer = printer.trim().to_string();
    if printer.is_empty() {
        return Err("Kein Bondrucker ausgewählt (Einstellungen → Bon & Druck).".into());
    }
    if data.is_empty() || data.len() > 1_000_000 {
        return Err("Ungültige Druckdaten.".into());
    }
    tauri::async_runtime::spawn_blocking(move || imp::print_raw(&printer, &data))
        .await
        .map_err(|e| format!("Druck fehlgeschlagen: {e}"))?
}

#[cfg(test)]
mod tests {
    #[test]
    fn rohdruck_in_datei() {
        let path = std::env::temp_dir().join(format!("bon-test-{}.bin", std::process::id()));
        let p = path.to_string_lossy().to_string();
        #[cfg(not(windows))]
        {
            super::imp::print_raw(&p, &[0x1b, 0x40, b'A', 0x0a]).unwrap();
            super::imp::print_raw(&p, &[b'B']).unwrap();
            assert_eq!(std::fs::read(&path).unwrap(), vec![0x1b, 0x40, b'A', 0x0a, b'B']);
            assert!(super::imp::print_raw("Drucker", &[1]).is_err());
            let _ = std::fs::remove_file(&path);
        }
        let _ = p;
    }
}
