//! Browser bindings for `whence-core`.
//!
//! Reports cross the boundary as JSON strings: one shape, defined once by `whence-core`.

use wasm_bindgen::prelude::*;

/// Version of the serialized report shape, so the UI can refuse a mismatched build.
#[wasm_bindgen]
pub fn schema_version() -> u32 {
    whence_core::SCHEMA_VERSION
}

const FAILED: &str = r#"{"state":"invalid","error":"report could not be serialized"}"#;

#[derive(serde::Deserialize)]
struct Policy {
    /// Also trust the official lists bundled in this build.
    #[serde(default)]
    official: bool,
    #[serde(flatten)]
    extra: whence_core::TrustConfig,
}

/// Where the bundled official trust lists came from, as JSON (upstream commit and file hashes).
#[wasm_bindgen]
pub fn official_trust_source() -> String {
    whence_core::official_source().to_string()
}

/// Parses the trust policy the page passes as JSON (`{signers, tsa, allowed}` of PEM strings).
/// `None` or an empty string means no policy. A policy that cannot be parsed is an error, never
/// silently "no policy".
fn trust_from(json: Option<String>) -> Result<whence_core::TrustConfig, String> {
    match json.as_deref().map(str::trim) {
        None | Some("") => Ok(whence_core::TrustConfig::default()),
        Some(text) => {
            let policy: Policy =
                serde_json::from_str(text).map_err(|e| format!("trust policy: {e}"))?;
            let mut config = if policy.official {
                whence_core::TrustConfig::official()
            } else {
                whence_core::TrustConfig::default()
            };
            config.signers.extend(policy.extra.signers);
            config.tsa.extend(policy.extra.tsa);
            config.allowed.extend(policy.extra.allowed);
            Ok(config)
        }
    }
}

fn bad_policy_json(kind: whence_core::Kind, message: &str) -> String {
    let mut report = whence_core::VerificationReport::unsigned(kind);
    report.state = whence_core::TrustState::Invalid;
    report.issues.push(whence_core::Issue {
        code: "whence.trust.config_invalid".to_owned(),
        severity: whence_core::Severity::Error,
        message: message.to_owned(),
    });
    serde_json::to_string(&report).unwrap_or_else(|_| FAILED.to_owned())
}

/// Verifies media or text bytes of the given MIME type and returns the report as JSON.
/// `trust_json` is an optional trust policy; without one nothing is trusted.
#[wasm_bindgen]
pub fn verify(bytes: &[u8], mime: &str, trust_json: Option<String>) -> String {
    let trust = match trust_from(trust_json) {
        Ok(trust) => trust,
        Err(message) => return bad_policy_json(whence_core::Kind::Media, &message),
    };
    let report = whence_core::verify_with(bytes, mime, &trust);
    // A report is plain data, so serializing cannot fail; fail closed if it somehow does.
    serde_json::to_string(&report).unwrap_or_else(|_| FAILED.to_owned())
}

/// Verifies a web article: `html` against a detached C2PA `manifest`, optionally checking the
/// URL the page was served from. Returns the report as JSON.
#[wasm_bindgen]
pub fn verify_article(
    html: &str,
    manifest: &[u8],
    page_url: Option<String>,
    trust_json: Option<String>,
) -> String {
    let trust = match trust_from(trust_json) {
        Ok(trust) => trust,
        Err(message) => return bad_policy_json(whence_core::Kind::Article, &message),
    };
    let report = whence_core::verify_article_with(html, manifest, page_url.as_deref(), &trust);
    serde_json::to_string(&report).unwrap_or_else(|_| FAILED.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn garbage_yields_a_report_not_a_panic() {
        let json = verify(b"not an image", "image/jpeg", None);
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert!(matches!(v["state"].as_str(), Some("unsigned" | "invalid")));
        assert_eq!(v["schema_version"], schema_version());
    }

    #[test]
    fn article_with_a_bad_manifest_is_not_verified() {
        let v: serde_json::Value =
            serde_json::from_str(&verify_article("<article>x</article>", b"junk", None, None))
                .unwrap();
        assert_eq!(v["kind"], "article");
        assert!(matches!(v["state"].as_str(), Some("invalid" | "unsigned")));
    }

    #[test]
    fn text_is_routed_to_the_text_path() {
        let v: serde_json::Value =
            serde_json::from_str(&verify(b"hello", "text/plain", None)).unwrap();
        assert_eq!(v["kind"], "text");
        assert_eq!(v["state"], "unsigned");
    }

    #[test]
    fn official_flag_loads_the_bundled_lists() {
        let json = verify(
            b"hello",
            "text/plain",
            Some(r#"{"official":true}"#.to_owned()),
        );
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_ne!(v["issues"][0]["code"], "whence.trust.config_invalid");
        let source: serde_json::Value = serde_json::from_str(&official_trust_source()).unwrap();
        assert_eq!(source["commit"].as_str().map(str::len), Some(40));
    }

    #[test]
    fn unparseable_trust_policy_fails_closed() {
        let json = verify(b"hello", "text/plain", Some("{not json".to_owned()));
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(v["state"], "invalid");
        assert_eq!(v["issues"][0]["code"], "whence.trust.config_invalid");
    }
}
