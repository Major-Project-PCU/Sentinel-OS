use super::models::{Assessment, Confidence, Indicator, Severity};

/// Below this score a subject is not worth an event. Weak signals on their own
/// (for example one busy CPU) stay quiet; they only matter in combination.
pub const REPORT_THRESHOLD: u32 = 20;

pub const CAVEAT: &str =
    "These indicators are suspicious but do not independently confirm malicious activity.";

/// Sum of indicator weights, capped at 100.
pub fn score(indicators: &[Indicator]) -> u32 {
    indicators.iter().map(|i| i.weight).sum::<u32>().min(100)
}

/// `None` means the score is too low to report.
pub fn severity_for(score: u32) -> Option<Severity> {
    if score < REPORT_THRESHOLD {
        return None;
    }
    match score {
        0..=39 => Some(Severity::Low),
        40..=59 => Some(Severity::Medium),
        60..=79 => Some(Severity::High),
        _ => Some(Severity::Critical),
    }
}

/// Counts how many independent indicators agree.
pub fn confidence_for(indicator_count: usize) -> Confidence {
    match indicator_count {
        0..=1 => Confidence::Low,
        2 => Confidence::Medium,
        _ => Confidence::High,
    }
}

pub fn assessment_for(severity: Severity) -> Assessment {
    match severity {
        Severity::Low => Assessment::Suspicious,
        Severity::Medium => Assessment::LikelySuspicious,
        Severity::High | Severity::Critical => Assessment::HighRisk,
    }
}

pub fn severity_label(severity: Severity) -> &'static str {
    match severity {
        Severity::Low => "LOW",
        Severity::Medium => "MEDIUM",
        Severity::High => "HIGH",
        Severity::Critical => "CRITICAL",
    }
}

/// Deterministic explanation: severity, every reason, then the caveat.
pub fn explain(subject: &str, severity: Severity, indicators: &[Indicator]) -> String {
    let reasons: Vec<String> = indicators
        .iter()
        .map(|i| i.description.trim_end_matches('.').to_lowercase_first())
        .collect();
    format!(
        "{subject} was flagged as {} risk because {}. {CAVEAT}",
        severity_label(severity),
        join_reasons(&reasons)
    )
}

fn join_reasons(reasons: &[String]) -> String {
    match reasons {
        [] => String::new(),
        [only] => only.clone(),
        [first, last] => format!("{first} and {last}"),
        [init @ .., last] => format!("{}, and {last}", init.join(", ")),
    }
}

trait LowercaseFirst {
    fn to_lowercase_first(&self) -> String;
}

impl LowercaseFirst for str {
    fn to_lowercase_first(&self) -> String {
        let mut chars = self.chars();
        match chars.next() {
            // Keep acronyms such as "CPU" intact. Rule descriptions never start
            // with a proper noun, so lowercasing the first letter is safe.
            Some(c) if c.is_ascii_uppercase() && !chars.clone().next().is_some_and(|n| n.is_uppercase()) => {
                c.to_ascii_lowercase().to_string() + chars.as_str()
            }
            Some(c) => c.to_string() + chars.as_str(),
            None => String::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ind(weight: u32, description: &str) -> Indicator {
        Indicator {
            id: "test",
            description: description.to_string(),
            weight,
        }
    }

    #[test]
    fn score_sums_and_caps_at_100() {
        assert_eq!(score(&[ind(30, "a"), ind(25, "b")]), 55);
        assert_eq!(score(&[ind(80, "a"), ind(80, "b")]), 100);
        assert_eq!(score(&[]), 0);
    }

    #[test]
    fn severity_bands_have_exact_boundaries() {
        assert_eq!(severity_for(19), None);
        assert_eq!(severity_for(20), Some(Severity::Low));
        assert_eq!(severity_for(39), Some(Severity::Low));
        assert_eq!(severity_for(40), Some(Severity::Medium));
        assert_eq!(severity_for(59), Some(Severity::Medium));
        assert_eq!(severity_for(60), Some(Severity::High));
        assert_eq!(severity_for(79), Some(Severity::High));
        assert_eq!(severity_for(80), Some(Severity::Critical));
        assert_eq!(severity_for(100), Some(Severity::Critical));
    }

    #[test]
    fn report_threshold_matches_the_lowest_band() {
        assert!(severity_for(REPORT_THRESHOLD).is_some());
        assert!(severity_for(REPORT_THRESHOLD - 1).is_none());
    }

    #[test]
    fn confidence_grows_with_independent_indicators() {
        assert_eq!(confidence_for(1), Confidence::Low);
        assert_eq!(confidence_for(2), Confidence::Medium);
        assert_eq!(confidence_for(3), Confidence::High);
        assert_eq!(confidence_for(7), Confidence::High);
    }

    #[test]
    fn assessment_never_claims_confirmed_malware() {
        assert_eq!(assessment_for(Severity::Low), Assessment::Suspicious);
        assert_eq!(assessment_for(Severity::Medium), Assessment::LikelySuspicious);
        assert_eq!(assessment_for(Severity::Critical), Assessment::HighRisk);
    }

    #[test]
    fn explanation_lists_every_reason_and_the_caveat() {
        let text = explain(
            "app.exe (PID 7)",
            Severity::High,
            &[
                ind(25, "Runs from a temporary folder."),
                ind(30, "Made an outbound connection."),
                ind(10, "Uses most of the CPU."),
            ],
        );
        assert!(text.starts_with("app.exe (PID 7) was flagged as HIGH risk because "));
        assert!(text.contains("runs from a temporary folder, made an outbound connection, and uses most of the CPU."));
        assert!(text.ends_with(CAVEAT));
    }

    #[test]
    fn single_and_double_reasons_read_naturally() {
        let one = explain("x", Severity::Low, &[ind(20, "Only reason.")]);
        assert!(one.contains("because only reason."));
        let two = explain("x", Severity::Low, &[ind(10, "First."), ind(10, "Second.")]);
        assert!(two.contains("because first and second."));
    }

    #[test]
    fn acronyms_and_proper_names_keep_their_capitals() {
        let text = explain("x", Severity::Low, &[ind(20, "CPU use is high.")]);
        assert!(text.contains("because CPU use is high."));
    }
}
