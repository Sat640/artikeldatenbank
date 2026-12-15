//! Testkasse – Windows-Programm (Tauri).
//!
//! Die gesamte Kassenlogik läuft in der Oberfläche (TypeScript, gemeinsam mit der Website).
//! Hier gibt es nur die lokale SQLite-Datenbank: Abfragen (`db_select`) und
//! mehrere Änderungen in einer Transaktion (`db_batch`).

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Deserialize;
use serde_json::{Map, Value};
use std::sync::Mutex;
use tauri::Manager;

mod datensicherung;
mod printer;
mod system;
mod updater;
mod windows_start;

/// Datenbankschema; dieselbe Datei nutzt auch die Browser-Vorschau (sql.js).
const SCHEMA: &str = include_str!("../schema.sql");

/// Migrationen in fester Reihenfolge; Nr. i läuft, wenn PRAGMA user_version < i + 1.
/// Dieselben Dateien nutzt die Browser-Vorschau (src/lib/db.ts).
const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/0001_kassensystem.sql"),
    include_str!("../migrations/0002_artikelfotos.sql"),
    include_str!("../migrations/0003_kassenbereiche.sql"),
];

struct Db(Mutex<Connection>);

#[derive(Deserialize)]
struct Statement {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

/// Wandelt einen JSON-Parameter in einen SQLite-Wert um.
/// `{"$ref": n}` steht für die neue ID aus Anweisung Nr. n derselben Transaktion.
fn to_sql(v: &Value, ids: &[i64]) -> Result<SqlValue, String> {
    Ok(match v {
        Value::Null => SqlValue::Null,
        Value::Bool(b) => SqlValue::Integer(i64::from(*b)),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else {
                SqlValue::Real(n.as_f64().unwrap_or(0.0))
            }
        }
        Value::String(s) => SqlValue::Text(s.clone()),
        Value::Object(o) => match o.get("$ref").and_then(Value::as_u64) {
            Some(i) => SqlValue::Integer(
                *ids
                    .get(i as usize)
                    .ok_or_else(|| format!("Ungültiger Verweis auf Anweisung {i}"))?,
            ),
            None => return Err("Ungültiger Parameter".into()),
        },
        Value::Array(_) => return Err("Listen sind als Parameter nicht erlaubt".into()),
    })
}

fn from_sql(v: ValueRef) -> Value {
    match v {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::from(i),
        ValueRef::Real(f) => Value::from(f),
        ValueRef::Text(t) => Value::from(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(_) => Value::Null,
    }
}

/// SELECT ausführen; jede Zeile als JSON-Objekt (Spaltenname → Wert)
fn select_rows(conn: &Connection, sql: &str, params: &[Value]) -> Result<Vec<Map<String, Value>>, String> {
    let mut stmt = conn.prepare_cached(sql).map_err(|e| e.to_string())?;
    let names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let args = params.iter().map(|p| to_sql(p, &[])).collect::<Result<Vec<_>, _>>()?;
    let mut rows = stmt.query(params_from_iter(args)).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut obj = Map::new();
        for (i, name) in names.iter().enumerate() {
            obj.insert(name.clone(), from_sql(row.get_ref(i).map_err(|e| e.to_string())?));
        }
        out.push(obj);
    }
    Ok(out)
}

/// Führt alle Anweisungen in einer Transaktion aus (bei einem Fehler wird alles zurückgerollt).
/// Liefert je Anweisung die zuletzt eingefügte ID.
fn run_batch(conn: &mut Connection, statements: &[Statement]) -> Result<Vec<i64>, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut ids: Vec<i64> = Vec::with_capacity(statements.len());
    for s in statements {
        let args = s.params.iter().map(|p| to_sql(p, &ids)).collect::<Result<Vec<_>, _>>()?;
        {
            let mut stmt = tx.prepare_cached(&s.sql).map_err(|e| e.to_string())?;
            stmt.execute(params_from_iter(args)).map_err(|e| e.to_string())?;
        }
        ids.push(tx.last_insert_rowid());
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(ids)
}

#[tauri::command]
fn db_select(state: tauri::State<Db>, sql: String, params: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    select_rows(&conn, &sql, &params)
}

#[tauri::command]
fn db_batch(state: tauri::State<Db>, statements: Vec<Statement>) -> Result<Vec<i64>, String> {
    let mut conn = state.0.lock().map_err(|e| e.to_string())?;
    run_batch(&mut conn, &statements)
}

/// Textdatei schreiben (Export, Datensicherung); der Pfad kommt aus dem Speichern-Dialog
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("Datei konnte nicht gespeichert werden: {e}"))
}

/// Textdatei lesen (Datensicherung einspielen); der Pfad kommt aus dem Öffnen-Dialog
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() > 200 * 1024 * 1024 {
        return Err("Die Datei ist zu groß.".into());
    }
    std::fs::read_to_string(&path).map_err(|e| format!("Datei konnte nicht gelesen werden: {e}"))
}

/// Datensicherung im Datenordner ablegen (z. B. automatisch vor einem Update); liefert den Pfad
#[tauri::command]
fn save_backup(app: tauri::AppHandle, name: String, contents: String) -> Result<String, String> {
    let ok = !name.is_empty() && name.len() <= 120 && name.ends_with(".json") && name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) && !name.contains("..");
    if !ok {
        return Err("Ungültiger Dateiname.".into());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("Sicherungen");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Ordner für Sicherungen konnte nicht angelegt werden: {e}"))?;
    let path = dir.join(&name);
    std::fs::write(&path, contents).map_err(|e| format!("Sicherung konnte nicht gespeichert werden: {e}"))?;
    Ok(path.display().to_string())
}

fn init_db(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(SCHEMA)?;
    let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    // Fremdschlüssel aus, damit beim Neuaufbau von Tabellen nichts mitgelöscht wird
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
    for (i, sql) in MIGRATIONS.iter().enumerate() {
        let n = i as i64 + 1;
        if version < n {
            conn.execute_batch(&format!("BEGIN; {sql}\nPRAGMA user_version = {n}; COMMIT;"))?;
        }
    }
    conn.execute_batch("PRAGMA foreign_keys = ON;")
}

fn open_db(app: &tauri::AppHandle) -> Result<Connection, Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    let conn = Connection::open(dir.join("testkasse.sqlite"))?;
    conn.execute_batch("PRAGMA journal_mode = WAL;")?;
    init_db(&conn)?;
    Ok(conn)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            windows_start::raise_priority();
            let conn = open_db(app.handle())?;
            app.manage(Db(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![db_select, db_batch, write_text_file, read_text_file, save_backup, printer::list_printers, printer::print_raw, updater::update_check, updater::update_install, system::system_power, windows_start::activation_read, windows_start::activation_write, windows_start::autostart_get, windows_start::autostart_set, datensicherung::backup_dir, datensicherung::backup_existing, datensicherung::backup_write])
        .run(tauri::generate_context!())
        .expect("Testkasse konnte nicht gestartet werden");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        init_db(&conn).unwrap();
        conn
    }

    fn st(sql: &str, params: Value) -> Statement {
        serde_json::from_value(json!({ "sql": sql, "params": params })).unwrap()
    }

    fn sale(conn: &mut Connection) -> i64 {
        let ids = run_batch(
            conn,
            &[
                st("INSERT INTO sales (created_at, cashier, payment, total, given, change) VALUES (?, ?, ?, ?, ?, ?)", json!(["2026-12-01T10:00:00Z", "Anna", "bar", 308, 500, 192])),
                st("INSERT INTO sale_items (sale_id, name, quantity, unit_price, deposit, vat_rate) VALUES (?, ?, ?, ?, ?, ?)", json!([{ "$ref": 0 }, "Cola", 2, 129, 25, 19])),
                st("INSERT INTO sale_items (sale_id, name, quantity, unit_price, deposit, vat_rate) VALUES (?, ?, ?, ?, ?, ?)", json!([{ "$ref": 0 }, "Tüte", 1, 10, 0, 0])),
            ],
        )
        .unwrap();
        ids[0]
    }

    #[test]
    fn verkauf_mit_positionen_und_verweis() {
        let mut conn = db();
        assert_eq!(sale(&mut conn), 1);
        assert_eq!(sale(&mut conn), 2);
        let rows = select_rows(&conn, "SELECT sale_id, name FROM sale_items WHERE sale_id = ? ORDER BY id", &[json!(2)]).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["sale_id"], json!(2));
        assert_eq!(rows[1]["name"], json!("Tüte"));
    }

    #[test]
    fn fehler_rollt_alles_zurueck() {
        let mut conn = db();
        let r = run_batch(
            &mut conn,
            &[
                st("INSERT INTO sales (created_at, cashier, payment, total) VALUES (?, ?, ?, ?)", json!(["x", "A", "bar", 1])),
                st("INSERT INTO sales (created_at, cashier, payment, total) VALUES (?, ?, ?, ?)", json!(["x", "A", "scheck", 1])),
            ],
        );
        assert!(r.is_err());
        let rows = select_rows(&conn, "SELECT count(*) AS n FROM sales", &[]).unwrap();
        assert_eq!(rows[0]["n"], json!(0));
    }

    #[test]
    fn loeschen_kaskadiert_und_nummern_beginnen_neu() {
        let mut conn = db();
        sale(&mut conn);
        sale(&mut conn);
        run_batch(&mut conn, &[st("DELETE FROM sales WHERE id = ?", json!([1]))]).unwrap();
        let n = select_rows(&conn, "SELECT count(*) AS n FROM sale_items", &[]).unwrap();
        assert_eq!(n[0]["n"], json!(2));
        run_batch(
            &mut conn,
            &[
                st("DELETE FROM sale_items", json!([])),
                st("DELETE FROM sales", json!([])),
                st("DELETE FROM sqlite_sequence WHERE name IN ('sales', 'sale_items')", json!([])),
            ],
        )
        .unwrap();
        assert_eq!(sale(&mut conn), 1);
    }

    #[test]
    fn migration_behaelt_alte_verkaeufe() {
        // Datenbank im Stand vor der Migration (nur schema.sql), mit einem Verkauf
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        conn.execute_batch(
            "INSERT INTO sales (created_at, cashier, payment, total) VALUES ('x', 'A', 'karte', 500);
             INSERT INTO sale_items (sale_id, name, quantity, unit_price, deposit, vat_rate) VALUES (1, 'Cola', 1, 500, 0, 19);",
        )
        .unwrap();
        init_db(&conn).unwrap();
        init_db(&conn).unwrap(); // zweiter Start: nichts passiert
        let rows = select_rows(&conn, "SELECT payment, card_amount, kind FROM sales", &[]).unwrap();
        assert_eq!(rows[0]["card_amount"], json!(500));
        assert_eq!(rows[0]["kind"], json!("verkauf"));
        let n = select_rows(&conn, "SELECT count(*) AS n FROM sale_items", &[]).unwrap();
        assert_eq!(n[0]["n"], json!(1));
        let v: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, MIGRATIONS.len() as i64);
        // alte Bons gehören zum Bereich Verkauf (0.9)
        let k = select_rows(&conn, "SELECT register FROM sales WHERE id = 1", &[]).unwrap();
        assert_eq!(k[0]["register"], json!("verkauf"));
        // Artikel haben eine Foto-Spalte (0.8)
        conn.execute_batch("INSERT INTO articles (id, name, price, vat_rate, image) VALUES (1, 'Cola', 129, 19, 'https://x/y.jpg')").unwrap();
        // gemischte Zahlung ist jetzt erlaubt
        conn.execute_batch("INSERT INTO sales (created_at, cashier, payment, total, card_amount) VALUES ('y', 'A', 'gemischt', 900, 400)").unwrap();
    }

    #[test]
    fn bon_loeschen_nummeriert_neu() {
        // dieselben Anweisungen wie deleteSaleStatements() in src/lib/store.ts
        let mut conn = db();
        for _ in 0..3 {
            sale(&mut conn);
        }
        let id = 2;
        let stmts = [
            st("PRAGMA defer_foreign_keys = ON", json!([])),
            st("UPDATE sales SET cancelled_by = NULL WHERE cancelled_by = ?", json!([id])),
            st("UPDATE sales SET ref_sale_id = NULL WHERE ref_sale_id = ?", json!([id])),
            st("DELETE FROM sale_items WHERE sale_id = ?", json!([id])),
            st("DELETE FROM sales WHERE id = ?", json!([id])),
            st("UPDATE sales SET id = -(id - 1) WHERE id > ?", json!([id])),
            st("UPDATE sales SET id = -id WHERE id < 0", json!([])),
            st("UPDATE sale_items SET sale_id = sale_id - 1 WHERE sale_id > ?", json!([id])),
            st("UPDATE sales SET ref_sale_id = ref_sale_id - 1 WHERE ref_sale_id > ?", json!([id])),
            st("UPDATE sales SET cancelled_by = cancelled_by - 1 WHERE cancelled_by > ?", json!([id])),
            st("UPDATE sqlite_sequence SET seq = (SELECT COALESCE(max(id), 0) FROM sales) WHERE name = 'sales'", json!([])),
        ];
        run_batch(&mut conn, &stmts).unwrap();
        let ids = select_rows(&conn, "SELECT id FROM sales ORDER BY id", &[]).unwrap();
        assert_eq!(ids.iter().map(|r| r["id"].clone()).collect::<Vec<_>>(), vec![json!(1), json!(2)]);
        let items = select_rows(&conn, "SELECT count(*) AS n FROM sale_items WHERE sale_id = 2", &[]).unwrap();
        assert_eq!(items[0]["n"], json!(2));
        assert_eq!(sale(&mut conn), 3); // nächste Nummer ohne Lücke
    }

    fn bereich_verkauf(conn: &mut Connection, register: &str) -> i64 {
        run_batch(conn, &[st("INSERT INTO sales (created_at, cashier, payment, total, register) VALUES ('x', 'A', 'bar', 100, ?)", json!([register]))]).unwrap()[0]
    }

    fn bereiche(conn: &Connection) -> Vec<Value> {
        select_rows(conn, "SELECT id, register FROM sales ORDER BY id", &[]).unwrap().iter().map(|r| json!([r["id"], r["register"]])).collect()
    }

    #[test]
    fn kassenbereiche_teilen_einen_nummernkreis() {
        let mut conn = db();
        bereich_verkauf(&mut conn, "verkauf");
        let a = bereich_verkauf(&mut conn, "augenbrauen");
        bereich_verkauf(&mut conn, "verkauf");
        assert_eq!(bereiche(&conn), vec![json!([1, "verkauf"]), json!([2, "augenbrauen"]), json!([3, "verkauf"])]);
        // Bon 2 (Augenbrauen) löschen: alle folgenden Bons rücken nach (wie deleteSaleStatements())
        let stmts = [
            st("PRAGMA defer_foreign_keys = ON", json!([])),
            st("DELETE FROM sales WHERE id = ?", json!([a])),
            st("UPDATE sales SET id = -(id - 1) WHERE id > ?", json!([a])),
            st("UPDATE sales SET id = -id WHERE id < 0", json!([])),
            st("UPDATE sqlite_sequence SET seq = (SELECT COALESCE(max(id), 0) FROM sales) WHERE name = 'sales'", json!([])),
        ];
        run_batch(&mut conn, &stmts).unwrap();
        assert_eq!(bereiche(&conn), vec![json!([1, "verkauf"]), json!([2, "verkauf"])]);
        assert_eq!(bereich_verkauf(&mut conn, "augenbrauen"), 3);
    }

    #[test]
    fn ungueltiger_verweis_wird_abgelehnt() {
        let mut conn = db();
        let r = run_batch(&mut conn, &[st("INSERT INTO settings (key, value) VALUES (?, ?)", json!([{ "$ref": 3 }, "x"]))]);
        assert!(r.is_err());
    }
}
