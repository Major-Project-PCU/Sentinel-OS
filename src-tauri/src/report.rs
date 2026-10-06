//! Local reports (Phase 15). A report is built on this computer and written to
//! a file the user chooses. Nothing is uploaded.

use std::fs;
use std::path::PathBuf;

use serde::Serialize;

use crate::error::AppError;
use crate::security::models::SecurityEvent;
use crate::security::posture::PostureScore;
use crate::security::scan::ScanReport;
use crate::system::models::SystemStats;
use crate::vault::validate_destination;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub generated_ms: u64,
    pub app: &'static str,
    pub version: &'static str,
    pub system: SystemStats,
    pub posture: PostureScore,
    pub events: Vec<SecurityEvent>,
    pub scans: Vec<ScanReport>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Json,
    Csv,
}

impl Format {
    pub fn extension(self) -> &'static str {
        match self {
            Format::Json => "json",
            Format::Csv => "csv",
        }
    }
}

/// A spreadsheet treats a cell starting with `=`, `+`, `-` or `@` as a formula.
/// Event subjects come from file and program names, which anyone can choose, so
/// those cells are prefixed with an apostrophe to keep them as plain text.
fn csv_cell(value: &str) -> String {
    let flat: String = value.chars().map(|c| if c == '\r' || c == '\n' { ' ' } else { c }).collect();
    let guarded = if flat.starts_with(['=', '+', '-', '@', '\t']) {
        format!("'{flat}")
    } else {
        flat
    };
    if guarded.contains([',', '"']) {
        format!("\"{}\"", guarded.replace('"', "\"\""))
    } else {
        guarded
    }
}

pub fn events_csv(events: &[SecurityEvent]) -> String {
    let mut out = String::from(
        "id,type,severity,score,confidence,status,subject,first_seen,last_seen,occurrences,reasons\r\n",
    );
    for e in events {
        let reasons = e.indicators.iter().map(|i| i.description.as_str()).collect::<Vec<_>>().join("; ");
        let row = [
            csv_cell(&e.id),
            csv_cell(&serde_json::to_value(e.event_type).ok().and_then(|v| v.as_str().map(String::from)).unwrap_or_default()),
            csv_cell(&format!("{:?}", e.severity).to_lowercase()),
            e.score.to_string(),
            csv_cell(&format!("{:?}", e.confidence).to_lowercase()),
            csv_cell(&format!("{:?}", e.status).to_lowercase()),
            csv_cell(&e.subject),
            e.first_seen_ms.to_string(),
            e.last_seen_ms.to_string(),
            e.occurrences.to_string(),
            csv_cell(&reasons),
        ];
        out.push_str(&row.join(","));
        out.push_str("\r\n");
    }
    out
}

pub fn render(report: &Report, format: Format) -> Result<String, AppError> {
    match format {
        Format::Json => serde_json::to_string_pretty(report)
            .map_err(|_| AppError::new("report_failed", "The report could not be built.")),
        Format::Csv => Ok(events_csv(&report.events)),
    }
}

/// Checks the destination and writes the report. The extension must match the
/// format so a report cannot be written over, for example, a `.dll`.
pub fn write(report: &Report, format: Format, destination: &str) -> Result<PathBuf, AppError> {
    let path = validate_destination(destination)?;
    let matches = path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case(format.extension()));
    if !matches {
        return Err(AppError::new(
            "report_extension",
            format!("Save the report with a .{} file name.", format.extension()),
        ));
    }
    if path.is_dir() {
        return Err(AppError::new("path_invalid", "Choose a file name, not a folder."));
    }
    let text = render(report, format)?;
    fs::write(&path, text).map_err(|e| {
        eprintln!("report: write failed: {e}");
        AppError::new("path_unwritable", "The report could not be written to that location.")
    })?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::security::models::{EventType, Fact, Finding, Indicator};
    use crate::security::posture;
    use crate::security::store::EventStore;

    fn sample(subject: &str) -> Report {
        let mut store = EventStore::new(10);
        store.record(
            &Finding {
                fingerprint: "fp".into(),
                event_type: EventType::File,
                subject: subject.into(),
                pid: None,
                indicators: vec![Indicator {
                    id: "file.double_extension",
                    description: "Has two extensions, one is a program.".into(),
                    weight: 60,
                }],
                facts: vec![Fact::new("Path", "C:\\x")],
            },
            1,
        );
        let events = store.list();
        Report {
            generated_ms: 5,
            app: "SentinelOS",
            version: "0.1.0",
            system: SystemStats {
                timestamp_ms: 1,
                cpu_usage_percent: 1.0,
                memory_used_bytes: 1,
                memory_total_bytes: 2,
                disk_used_bytes: 1,
                disk_total_bytes: 2,
                uptime_seconds: 1,
                hostname: "pc".into(),
                os_name: "Windows".into(),
                os_version: "11".into(),
            },
            posture: posture::compute(events.iter()),
            events,
            scans: Vec::new(),
        }
    }

    #[test]
    fn csv_has_a_header_and_one_row_per_event() {
        let csv = events_csv(&sample("a.pdf.exe").events);
        let lines: Vec<&str> = csv.trim_end().split("\r\n").collect();
        assert_eq!(lines.len(), 2);
        assert!(lines[0].starts_with("id,type,severity"));
        assert!(lines[1].starts_with("evt-000001,file_anomaly,"));
    }

    #[test]
    fn csv_cells_that_look_like_formulas_are_neutralised() {
        assert_eq!(csv_cell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
        assert_eq!(csv_cell("+1"), "'+1");
        assert_eq!(csv_cell("@SUM(A1)"), "'@SUM(A1)");
        assert_eq!(csv_cell("-2"), "'-2");
        assert_eq!(csv_cell("normal"), "normal");
    }

    #[test]
    fn csv_quotes_commas_and_flattens_newlines() {
        assert_eq!(csv_cell("a,b"), "\"a,b\"");
        assert_eq!(csv_cell("a\nb"), "a b");
        assert_eq!(csv_cell("say \"hi\""), "\"say \"\"hi\"\"\"");
    }

    #[test]
    fn json_report_has_the_expected_shape() {
        let text = render(&sample("a.exe"), Format::Json).unwrap();
        let v: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(v["app"], "SentinelOS");
        assert_eq!(v["events"][0]["id"], "evt-000001");
        assert_eq!(v["posture"]["openEvents"], 1);
        assert_eq!(v["system"]["hostname"], "pc");
        assert!(v["scans"].as_array().unwrap().is_empty());
    }

    #[test]
    fn writing_checks_the_extension_and_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let report = sample("a.exe");

        let ok = dir.path().join("report.json");
        write(&report, Format::Json, &ok.to_string_lossy()).unwrap();
        assert!(fs::read_to_string(&ok).unwrap().contains("evt-000001"));

        let wrong = dir.path().join("report.dll");
        assert_eq!(write(&report, Format::Json, &wrong.to_string_lossy()).unwrap_err().code, "report_extension");
        assert!(!wrong.exists());

        let missing = dir.path().join("nope").join("r.csv");
        assert!(write(&report, Format::Csv, &missing.to_string_lossy()).is_err());
    }
}
