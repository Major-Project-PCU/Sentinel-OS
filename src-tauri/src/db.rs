//! SQLite persistence (Phase 10). One file in the app data folder holds events,
//! scan history, settings, the audit log and the vault index.
//!
//! Events and scan reports are stored as JSON next to a few indexed columns,
//! so adding a field to a model never needs a migration.

use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

use crate::error::AppError;
use crate::security::models::SecurityEvent;
use crate::security::scan::ScanReport;
use crate::system::{lock, now_ms};

/// Newest schema version. Each migration below moves the file up by one.
const SCHEMA_VERSION: i32 = 1;

const MIGRATIONS: [&str; 1] = [r#"
    CREATE TABLE events (
        id TEXT PRIMARY KEY,
        fingerprint TEXT NOT NULL,
        last_seen_ms INTEGER NOT NULL,
        json TEXT NOT NULL
    );
    CREATE INDEX events_fingerprint ON events (fingerprint);
    CREATE TABLE scans (
        id TEXT PRIMARY KEY,
        started_ms INTEGER NOT NULL,
        json TEXT NOT NULL
    );
    CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    CREATE TABLE audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        time_ms INTEGER NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL
    );
    CREATE TABLE vault_items (
        id TEXT PRIMARY KEY,
        added_ms INTEGER NOT NULL,
        meta BLOB NOT NULL
    );
"#];

const AUDIT_KEEP: i64 = 5000;

fn db_err(context: &str, e: rusqlite::Error) -> AppError {
    eprintln!("database: {context}: {e}");
    AppError::new(
        "database_error",
        "SentinelOS could not read or write its local database. Restart the app and try again.",
    )
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub id: i64,
    pub time_ms: u64,
    pub action: String,
    pub detail: String,
}

/// A vault row. `meta` is encrypted; the database never sees file names.
#[derive(Clone, Debug)]
pub struct VaultRow {
    pub id: String,
    pub added_ms: u64,
    pub meta: Vec<u8>,
}

pub struct Db {
    conn: Mutex<Connection>,
}

impl Db {
    pub fn open(path: &Path) -> Result<Self, AppError> {
        let conn = Connection::open(path).map_err(|e| db_err("open", e))?;
        Self::init(conn)
    }

    pub fn open_in_memory() -> Result<Self, AppError> {
        let conn = Connection::open_in_memory().map_err(|e| db_err("open in memory", e))?;
        Self::init(conn)
    }

    fn init(mut conn: Connection) -> Result<Self, AppError> {
        // WAL is a no-op for in-memory databases, so ignore its result.
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        conn.pragma_update(None, "synchronous", "NORMAL")
            .map_err(|e| db_err("pragma", e))?;
        migrate(&mut conn)?;
        Ok(Self { conn: Mutex::new(conn) })
    }

    // ---- events ----

    /// Inserts or replaces the given events in one transaction.
    pub fn save_events(&self, events: &[SecurityEvent]) -> Result<(), AppError> {
        if events.is_empty() {
            return Ok(());
        }
        let mut conn = lock(&self.conn);
        let tx = conn.transaction().map_err(|e| db_err("begin", e))?;
        for event in events {
            let json = serde_json::to_string(event).map_err(|_| {
                AppError::new("database_error", "An event could not be saved.")
            })?;
            tx.execute(
                "INSERT INTO events (id, fingerprint, last_seen_ms, json) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(id) DO UPDATE SET fingerprint = ?2, last_seen_ms = ?3, json = ?4",
                params![event.id, event.fingerprint, event.last_seen_ms as i64, json],
            )
            .map_err(|e| db_err("save event", e))?;
        }
        tx.commit().map_err(|e| db_err("commit", e))
    }

    pub fn delete_events(&self, ids: &[String]) -> Result<(), AppError> {
        if ids.is_empty() {
            return Ok(());
        }
        let mut conn = lock(&self.conn);
        let tx = conn.transaction().map_err(|e| db_err("begin", e))?;
        for id in ids {
            tx.execute("DELETE FROM events WHERE id = ?1", params![id])
                .map_err(|e| db_err("delete event", e))?;
        }
        tx.commit().map_err(|e| db_err("commit", e))
    }

    /// Rows that no longer parse are skipped, so one bad row cannot stop the
    /// app from starting.
    pub fn load_events(&self) -> Result<Vec<SecurityEvent>, AppError> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare("SELECT fingerprint, json FROM events ORDER BY id")
            .map_err(|e| db_err("prepare events", e))?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| db_err("read events", e))?;
        let mut out = Vec::new();
        for row in rows {
            let (fingerprint, json) = row.map_err(|e| db_err("read event row", e))?;
            match serde_json::from_str::<SecurityEvent>(&json) {
                Ok(mut event) => {
                    event.fingerprint = fingerprint;
                    out.push(event);
                }
                Err(e) => eprintln!("database: skipping an unreadable event row: {e}"),
            }
        }
        Ok(out)
    }

    // ---- scans ----

    /// Saves a report and keeps only the newest `keep` reports.
    pub fn save_scan(&self, report: &ScanReport, keep: usize) -> Result<(), AppError> {
        let json = serde_json::to_string(report)
            .map_err(|_| AppError::new("database_error", "A scan report could not be saved."))?;
        let mut conn = lock(&self.conn);
        let tx = conn.transaction().map_err(|e| db_err("begin", e))?;
        tx.execute(
            "INSERT OR REPLACE INTO scans (id, started_ms, json) VALUES (?1, ?2, ?3)",
            params![report.id, report.started_ms as i64, json],
        )
        .map_err(|e| db_err("save scan", e))?;
        tx.execute(
            "DELETE FROM scans WHERE id NOT IN (SELECT id FROM scans ORDER BY started_ms DESC, id DESC LIMIT ?1)",
            params![keep as i64],
        )
        .map_err(|e| db_err("trim scans", e))?;
        tx.commit().map_err(|e| db_err("commit", e))
    }

    /// Newest first.
    pub fn load_scans(&self) -> Result<Vec<ScanReport>, AppError> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare("SELECT json FROM scans ORDER BY started_ms DESC, id DESC")
            .map_err(|e| db_err("prepare scans", e))?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| db_err("read scans", e))?;
        let mut out = Vec::new();
        for row in rows {
            let json = row.map_err(|e| db_err("read scan row", e))?;
            match serde_json::from_str::<ScanReport>(&json) {
                Ok(report) => out.push(report),
                Err(e) => eprintln!("database: skipping an unreadable scan row: {e}"),
            }
        }
        Ok(out)
    }

    // ---- settings ----

    pub fn get_setting(&self, key: &str) -> Result<Option<String>, AppError> {
        lock(&self.conn)
            .query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| r.get(0))
            .optional()
            .map_err(|e| db_err("get setting", e))
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), AppError> {
        lock(&self.conn)
            .execute(
                "INSERT INTO settings (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = ?2",
                params![key, value],
            )
            .map(|_| ())
            .map_err(|e| db_err("set setting", e))
    }

    // ---- audit log ----

    pub fn audit(&self, action: &str, detail: &str) -> Result<(), AppError> {
        let conn = lock(&self.conn);
        conn.execute(
            "INSERT INTO audit (time_ms, action, detail) VALUES (?1, ?2, ?3)",
            params![now_ms() as i64, action, detail],
        )
        .map_err(|e| db_err("write audit", e))?;
        conn.execute(
            "DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - ?1",
            params![AUDIT_KEEP],
        )
        .map_err(|e| db_err("trim audit", e))?;
        Ok(())
    }

    /// Newest first.
    pub fn audit_log(&self, limit: u32) -> Result<Vec<AuditEntry>, AppError> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare("SELECT id, time_ms, action, detail FROM audit ORDER BY id DESC LIMIT ?1")
            .map_err(|e| db_err("prepare audit", e))?;
        let rows = stmt
            .query_map(params![limit as i64], |r| {
                Ok(AuditEntry {
                    id: r.get(0)?,
                    time_ms: r.get::<_, i64>(1)?.max(0) as u64,
                    action: r.get(2)?,
                    detail: r.get(3)?,
                })
            })
            .map_err(|e| db_err("read audit", e))?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| db_err("read audit row", e))
    }

    // ---- vault index ----

    pub fn add_vault_row(&self, row: &VaultRow) -> Result<(), AppError> {
        lock(&self.conn)
            .execute(
                "INSERT INTO vault_items (id, added_ms, meta) VALUES (?1, ?2, ?3)",
                params![row.id, row.added_ms as i64, row.meta],
            )
            .map(|_| ())
            .map_err(|e| db_err("add vault row", e))
    }

    pub fn vault_rows(&self) -> Result<Vec<VaultRow>, AppError> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare("SELECT id, added_ms, meta FROM vault_items ORDER BY added_ms DESC, id")
            .map_err(|e| db_err("prepare vault", e))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(VaultRow {
                    id: r.get(0)?,
                    added_ms: r.get::<_, i64>(1)?.max(0) as u64,
                    meta: r.get(2)?,
                })
            })
            .map_err(|e| db_err("read vault", e))?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| db_err("read vault row", e))
    }

    pub fn vault_row(&self, id: &str) -> Result<Option<VaultRow>, AppError> {
        lock(&self.conn)
            .query_row(
                "SELECT id, added_ms, meta FROM vault_items WHERE id = ?1",
                params![id],
                |r| {
                    Ok(VaultRow {
                        id: r.get(0)?,
                        added_ms: r.get::<_, i64>(1)?.max(0) as u64,
                        meta: r.get(2)?,
                    })
                },
            )
            .optional()
            .map_err(|e| db_err("get vault row", e))
    }

    pub fn delete_vault_row(&self, id: &str) -> Result<(), AppError> {
        lock(&self.conn)
            .execute("DELETE FROM vault_items WHERE id = ?1", params![id])
            .map(|_| ())
            .map_err(|e| db_err("delete vault row", e))
    }
}

fn migrate(conn: &mut Connection) -> Result<(), AppError> {
    let current: i32 = conn
        .pragma_query_value(None, "user_version", |r| r.get(0))
        .map_err(|e| db_err("read version", e))?;
    if current > SCHEMA_VERSION {
        return Err(AppError::new(
            "database_too_new",
            "The SentinelOS database was written by a newer version of the app. Update SentinelOS to open it.",
        ));
    }
    for (index, sql) in MIGRATIONS.iter().enumerate() {
        let version = index as i32 + 1;
        if version <= current {
            continue;
        }
        let tx = conn.transaction().map_err(|e| db_err("begin migration", e))?;
        tx.execute_batch(sql).map_err(|e| db_err("run migration", e))?;
        tx.pragma_update(None, "user_version", version)
            .map_err(|e| db_err("set version", e))?;
        tx.commit().map_err(|e| db_err("commit migration", e))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::security::models::{EventType, Fact, Finding, Indicator};
    use crate::security::store::EventStore;

    fn event(fp: &str) -> SecurityEvent {
        let mut store = EventStore::new(10);
        store.record(
            &Finding {
                fingerprint: fp.into(),
                event_type: EventType::Process,
                subject: "x.exe (PID 1)".into(),
                pid: Some(1),
                indicators: vec![Indicator {
                    id: "process.temp_location",
                    description: "Runs from a temp folder.".into(),
                    weight: 40,
                }],
                facts: vec![Fact::new("PID", "1")],
            },
            500,
        );
        store.list().remove(0)
    }

    #[test]
    fn events_survive_a_round_trip_including_the_fingerprint() {
        let db = Db::open_in_memory().unwrap();
        let e = event("fp-1");
        db.save_events(std::slice::from_ref(&e)).unwrap();
        let loaded = db.load_events().unwrap();
        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].id, e.id);
        assert_eq!(loaded[0].fingerprint, "fp-1");
        assert_eq!(loaded[0].indicators[0].id, "process.temp_location");
        assert_eq!(loaded[0].source, "security_engine");
        assert_eq!(loaded[0].severity, e.severity);
    }

    #[test]
    fn saving_an_event_twice_updates_it() {
        let db = Db::open_in_memory().unwrap();
        let mut e = event("fp-1");
        db.save_events(std::slice::from_ref(&e)).unwrap();
        e.occurrences = 9;
        db.save_events(&[e]).unwrap();
        let loaded = db.load_events().unwrap();
        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].occurrences, 9);
    }

    #[test]
    fn deleted_events_are_gone() {
        let db = Db::open_in_memory().unwrap();
        let e = event("fp-1");
        db.save_events(std::slice::from_ref(&e)).unwrap();
        db.delete_events(&[e.id]).unwrap();
        assert!(db.load_events().unwrap().is_empty());
    }

    #[test]
    fn an_unreadable_event_row_is_skipped_not_fatal() {
        let db = Db::open_in_memory().unwrap();
        db.save_events(&[event("fp-1")]).unwrap();
        lock(&db.conn)
            .execute(
                "INSERT INTO events (id, fingerprint, last_seen_ms, json) VALUES ('evt-bad', 'x', 1, '{nope')",
                [],
            )
            .unwrap();
        assert_eq!(db.load_events().unwrap().len(), 1);
    }

    #[test]
    fn settings_round_trip_and_overwrite() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.get_setting("model").unwrap(), None);
        db.set_setting("model", "mistral").unwrap();
        db.set_setting("model", "llama3").unwrap();
        assert_eq!(db.get_setting("model").unwrap().as_deref(), Some("llama3"));
    }

    #[test]
    fn audit_log_is_newest_first_and_limited() {
        let db = Db::open_in_memory().unwrap();
        for i in 0..5 {
            db.audit("test", &format!("entry {i}")).unwrap();
        }
        let log = db.audit_log(3).unwrap();
        assert_eq!(log.len(), 3);
        assert_eq!(log[0].detail, "entry 4");
        assert_eq!(log[2].detail, "entry 2");
    }

    #[test]
    fn vault_rows_round_trip() {
        let db = Db::open_in_memory().unwrap();
        db.add_vault_row(&VaultRow { id: "a".into(), added_ms: 1, meta: vec![1, 2, 3] }).unwrap();
        db.add_vault_row(&VaultRow { id: "b".into(), added_ms: 2, meta: vec![4] }).unwrap();
        let rows = db.vault_rows().unwrap();
        assert_eq!(rows.iter().map(|r| r.id.as_str()).collect::<Vec<_>>(), ["b", "a"]);
        assert_eq!(db.vault_row("a").unwrap().unwrap().meta, vec![1, 2, 3]);
        db.delete_vault_row("a").unwrap();
        assert!(db.vault_row("a").unwrap().is_none());
    }

    #[test]
    fn data_persists_across_reopening_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.db");
        {
            let db = Db::open(&path).unwrap();
            db.save_events(&[event("fp-1")]).unwrap();
            db.set_setting("k", "v").unwrap();
        }
        let db = Db::open(&path).unwrap();
        assert_eq!(db.load_events().unwrap().len(), 1);
        assert_eq!(db.get_setting("k").unwrap().as_deref(), Some("v"));
    }

    #[test]
    fn a_database_from_a_newer_version_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("future.db");
        Connection::open(&path)
            .unwrap()
            .pragma_update(None, "user_version", SCHEMA_VERSION + 1)
            .unwrap();
        let err = Db::open(&path).err().unwrap();
        assert_eq!(err.code, "database_too_new");
    }
}
