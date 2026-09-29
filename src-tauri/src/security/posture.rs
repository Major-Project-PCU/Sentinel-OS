use serde::Serialize;

use super::models::{SecurityEvent, Severity};

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PostureLevel {
    Good,
    Fair,
    Poor,
    AtRisk,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PostureFactor {
    pub label: String,
    pub count: u32,
    pub points_lost: u32,
}

/// A number the user can check by hand: 100 minus a fixed penalty per open event.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PostureScore {
    pub score: u32,
    pub level: PostureLevel,
    pub open_events: u32,
    pub factors: Vec<PostureFactor>,
    pub summary: String,
}

const PENALTIES: [(Severity, &str, u32); 4] = [
    (Severity::Critical, "Critical", 30),
    (Severity::High, "High", 20),
    (Severity::Medium, "Medium", 10),
    (Severity::Low, "Low", 4),
];

pub fn level_for(score: u32) -> PostureLevel {
    match score {
        90..=100 => PostureLevel::Good,
        70..=89 => PostureLevel::Fair,
        40..=69 => PostureLevel::Poor,
        _ => PostureLevel::AtRisk,
    }
}

/// Only open events count. Reviewing or dismissing an event restores its points.
pub fn compute<'a>(open: impl Iterator<Item = &'a SecurityEvent>) -> PostureScore {
    let mut counts = [0u32; 4];
    let mut total = 0;
    for event in open {
        total += 1;
        let slot = PENALTIES.iter().position(|(s, _, _)| *s == event.severity).unwrap_or(3);
        counts[slot] += 1;
    }

    let factors: Vec<PostureFactor> = PENALTIES
        .iter()
        .zip(counts)
        .filter(|(_, count)| *count > 0)
        .map(|((_, label, penalty), count)| PostureFactor {
            label: format!("{label} severity"),
            count,
            points_lost: penalty * count,
        })
        .collect();

    let lost: u32 = factors.iter().map(|f| f.points_lost).sum();
    let score = 100u32.saturating_sub(lost);

    let summary = if total == 0 {
        "No open security events. This reflects the rules SentinelOS runs locally, not a guarantee that the machine is safe.".to_string()
    } else {
        format!(
            "{total} open security {} lowered the score by {}. Review or dismiss events to change it.",
            if total == 1 { "event" } else { "events" },
            100 - score
        )
    };

    PostureScore {
        score,
        level: level_for(score),
        open_events: total,
        factors,
        summary,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::security::models::{
        Assessment, Confidence, EventStatus, EventType,
    };

    fn event(severity: Severity) -> SecurityEvent {
        SecurityEvent {
            id: "e".into(),
            event_type: EventType::Process,
            severity,
            score: 50,
            confidence: Confidence::Low,
            assessment: Assessment::Suspicious,
            source: "security_engine",
            title: String::new(),
            description: String::new(),
            subject: String::new(),
            pid: None,
            indicators: vec![],
            facts: vec![],
            status: EventStatus::Open,
            first_seen_ms: 0,
            last_seen_ms: 0,
            occurrences: 1,
            fingerprint: String::new(),
        }
    }

    #[test]
    fn no_events_scores_100_and_says_it_is_not_a_guarantee() {
        let s = compute(std::iter::empty());
        assert_eq!(s.score, 100);
        assert_eq!(s.level, PostureLevel::Good);
        assert!(s.factors.is_empty());
        assert!(s.summary.contains("not a guarantee"));
    }

    #[test]
    fn each_severity_has_a_fixed_penalty() {
        let events = [event(Severity::Critical), event(Severity::High), event(Severity::Medium), event(Severity::Low)];
        let s = compute(events.iter());
        assert_eq!(s.score, 100 - 30 - 20 - 10 - 4);
        assert_eq!(s.open_events, 4);
        assert_eq!(s.factors.len(), 4);
        assert_eq!(s.factors[0].label, "Critical severity");
        assert_eq!(s.factors[0].points_lost, 30);
    }

    #[test]
    fn repeated_events_multiply_the_penalty() {
        let events = [event(Severity::Medium), event(Severity::Medium)];
        let s = compute(events.iter());
        assert_eq!(s.score, 80);
        assert_eq!(s.factors[0].count, 2);
        assert_eq!(s.factors[0].points_lost, 20);
        assert!(s.summary.starts_with("2 open security events lowered the score by 20"));
    }

    #[test]
    fn score_never_goes_below_zero() {
        let events: Vec<SecurityEvent> = (0..10).map(|_| event(Severity::Critical)).collect();
        let s = compute(events.iter());
        assert_eq!(s.score, 0);
        assert_eq!(s.level, PostureLevel::AtRisk);
    }

    #[test]
    fn level_bands_have_exact_boundaries() {
        assert_eq!(level_for(100), PostureLevel::Good);
        assert_eq!(level_for(90), PostureLevel::Good);
        assert_eq!(level_for(89), PostureLevel::Fair);
        assert_eq!(level_for(70), PostureLevel::Fair);
        assert_eq!(level_for(69), PostureLevel::Poor);
        assert_eq!(level_for(40), PostureLevel::Poor);
        assert_eq!(level_for(39), PostureLevel::AtRisk);
    }

    #[test]
    fn singular_wording_for_one_event() {
        let s = compute([event(Severity::Low)].iter());
        assert!(s.summary.starts_with("1 open security event lowered"));
    }
}
