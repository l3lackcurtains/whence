//! Text provenance: C2PA 2.4 text manifests, validated by c2pa-rs.
//!
//! Unstructured text (`text/plain`) carries its manifest in an invisible run of Unicode
//! variation selectors after the visible text (A.8). Structured text (Markdown, YAML, source
//! code and similar) carries it in a delimited comment block (A.9). c2pa-rs reads both; this
//! module adds the checks it does not make.

use crate::media::verify_as;
use crate::report::{Issue, Kind, Severity, TrustState, VerificationReport};
use crate::trust::TrustConfig;

/// MIME types handled by the text path.
pub const TEXT_MIMES: &[&str] = &[
    "text/plain",
    "text/markdown",
    "application/yaml",
    "application/toml",
    "text/css",
    "text/javascript",
    "text/x-python",
    "application/sql",
    "application/x-tex",
    "text/vtt",
    "application/rss+xml",
    "application/atom+xml",
];

/// Whether `mime` is verified by [`verify_text`].
pub fn is_text_mime(mime: &str) -> bool {
    TEXT_MIMES.contains(&mime)
}

/// Verifies text bytes of the given MIME type.
///
/// Text that is not valid UTF-8 is `invalid`. More than one embedded manifest is `invalid`:
/// the specification rejects it (`manifest.text.multipleWrappers`), and accepting either one
/// would let an attacker choose which claim applies.
pub fn verify_text(bytes: &[u8], mime: &str) -> VerificationReport {
    verify_text_with(bytes, mime, &TrustConfig::default())
}

/// [`verify_text`] with a trust policy.
pub fn verify_text_with(bytes: &[u8], mime: &str, trust: &TrustConfig) -> VerificationReport {
    let Ok(text) = std::str::from_utf8(bytes) else {
        return rejected(
            "whence.text.not_utf8",
            "text is not valid UTF-8, so its manifest cannot be located",
        );
    };
    if mime == "text/plain" && wrapper_count(text) > 1 {
        return rejected(
            "manifest.text.multipleWrappers",
            "more than one embedded manifest; the specification rejects this",
        );
    }
    verify_as(bytes, mime, Kind::Text, trust)
}

fn rejected(code: &str, message: &str) -> VerificationReport {
    let mut report = VerificationReport::unsigned(Kind::Text);
    report.state = TrustState::Invalid;
    report.issues.push(Issue {
        code: code.to_owned(),
        severity: Severity::Error,
        message: message.to_owned(),
    });
    report
}

/// Counts wrapper start markers: U+FEFF directly followed by a variation selector.
fn wrapper_count(text: &str) -> usize {
    let is_vs = |c: char| matches!(c, '\u{FE00}'..='\u{FE0F}' | '\u{E0100}'..='\u{E01EF}');
    let mut count = 0;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{FEFF}' && chars.peek().is_some_and(|&n| is_vs(n)) {
            count += 1;
        }
    }
    count
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_markers_followed_by_selectors_only() {
        assert_eq!(wrapper_count("plain text"), 0);
        assert_eq!(wrapper_count("a\u{FEFF}b"), 0); // a byte-order mark is not a wrapper
        assert_eq!(wrapper_count("a\u{FEFF}\u{E0133}\u{E0122}"), 1);
        assert_eq!(wrapper_count("a\u{FEFF}\u{E0133}b\u{FEFF}\u{FE01}"), 2);
    }

    #[test]
    fn mime_routing() {
        assert!(is_text_mime("text/plain") && is_text_mime("text/markdown"));
        assert!(!is_text_mime("image/jpeg"));
    }
}
