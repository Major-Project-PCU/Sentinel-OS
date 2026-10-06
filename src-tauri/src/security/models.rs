use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Deserializer, Serialize};

/// Rule ids are `&'static str` in the rules. Ids read back from the database
/// are interned so each distinct id is leaked once, however often it is loaded.
/// The set of ids is the set of rules, so it stays small.
fn intern(id: &str) -> &'static str {
    static IDS: OnceLock<Mutex<HashMap<String, &'static str>>> = OnceLock::new();
    let mut map = IDS
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|p| p.into_inner());
    if let Some(known) = map.get(id) {
        return known;
    }
    let leaked: &'static str = Box::leak(id.to_string().into_boxed_str());
    map.insert(id.to_string(), leaked);
    leaked
}

impl<'de> Deserialize<'de> for Indicator {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Raw {
            id: String,
            description: String,
            weight: u32,
        }
        let raw = Raw::deserialize(d)?;
        Ok(Indicator { id: intern(&raw.id), description: raw.description, weight: raw.weight })
    }
}

fn event_source() -> &'static str {
    "security_engine"
}

/// Ordered so `Critical > High > Medium > Low`.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

/// Serialized as `process_anomaly`, `network_anomaly` and `file_anomaly`.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum EventType {
    #[serde(rename = "process_anomaly")]
    Process,
    #[serde(rename = "network_anomaly")]
    Network,
    #[serde(rename = "file_anomaly")]
    File,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EventStatus {
    Open,
    Reviewed,
    Dismissed,
    /// A process or connection event from an earlier session that has not been
    /// seen since the app started. It reopens if the same subject shows up again.
    Resolved,
}

/// How many independent indicators agree. This is not a probability of harm.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    Low,
    Medium,
    High,
}

/// The wording SentinelOS is allowed to use. There is deliberately no
/// "confirmed malicious" value: that needs an authoritative external source,
/// and no rule in this engine can provide one.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Assessment {
    Suspicious,
    LikelySuspicious,
    HighRisk,
}

/// One reason a subject was flagged.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Indicator {
    /// Stable rule identifier such as `process.temp_location`.
    pub id: &'static str,
    /// Plain-language reason shown to the user.
    pub description: String,
    /// Contribution to the score (0 to 100 in total).
    pub weight: u32,
}

/// A labelled fact gathered while judging a subject, shown as evidence.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Fact {
    pub label: String,
    pub value: String,
}

impl Fact {
    pub fn new(label: &str, value: impl Into<String>) -> Self {
        Self {
            label: label.to_string(),
            value: value.into(),
        }
    }
}

/// What a rule set concluded about one subject, before it becomes an event.
#[derive(Clone, Debug)]
pub struct Finding {
    /// Identifies the same subject across runs so it is not reported twice.
    pub fingerprint: String,
    pub event_type: EventType,
    /// Short human name, e.g. `invoice.pdf.exe (PID 4820)`.
    pub subject: String,
    /// The process involved, when there is one.
    pub pid: Option<u32>,
    pub indicators: Vec<Indicator>,
    pub facts: Vec<Fact>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEvent {
    pub id: String,
    pub event_type: EventType,
    pub severity: Severity,
    pub score: u32,
    pub confidence: Confidence,
    pub assessment: Assessment,
    #[serde(skip_deserializing, default = "event_source")]
    pub source: &'static str,
    pub title: String,
    pub description: String,
    pub subject: String,
    pub pid: Option<u32>,
    pub indicators: Vec<Indicator>,
    pub facts: Vec<Fact>,
    pub status: EventStatus,
    pub first_seen_ms: u64,
    pub last_seen_ms: u64,
    pub occurrences: u32,
    #[serde(skip, default)]
    pub fingerprint: String,
}
