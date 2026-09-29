use serde::{Deserialize, Serialize};

/// Ordered so `Critical > High > Medium > Low`.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

/// Serialized as `process_anomaly`, `network_anomaly` and `file_anomaly`.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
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
}

/// How many independent indicators agree. This is not a probability of harm.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    Low,
    Medium,
    High,
}

/// The wording SentinelOS is allowed to use. There is deliberately no
/// "confirmed malicious" value: that needs an authoritative external source,
/// and no rule in this engine can provide one.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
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
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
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

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEvent {
    pub id: String,
    pub event_type: EventType,
    pub severity: Severity,
    pub score: u32,
    pub confidence: Confidence,
    pub assessment: Assessment,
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
    #[serde(skip)]
    pub fingerprint: String,
}
