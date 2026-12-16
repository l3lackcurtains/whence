//! Media provenance: standard C2PA manifests, validated by `c2pa-rs`.

use std::collections::HashSet;
use std::io::Cursor;

use c2pa::{Error as C2paError, Reader, ValidationState};
use serde_json::Value;

use crate::report::{
    Edit, Issue, Kind, SCHEMA_VERSION, Severity, Signer, Timestamp, TrustState, VerificationReport,
};
use crate::trust::TrustConfig;

/// Verifies `bytes` of the given MIME type (for example `image/jpeg`).
///
/// Never panics on malformed input: anything that cannot be read as a manifest store becomes
/// `invalid`, and content with no manifest at all becomes `unsigned`.
pub fn verify_media(bytes: &[u8], mime: &str) -> VerificationReport {
    verify_media_with(bytes, mime, &TrustConfig::default())
}

/// [`verify_media`] with a trust policy.
pub fn verify_media_with(bytes: &[u8], mime: &str, trust: &TrustConfig) -> VerificationReport {
    verify_as(bytes, mime, Kind::Media, trust)
}

/// Shared by every format c2pa-rs reads; `kind` only labels the report.
pub(crate) fn verify_as(
    bytes: &[u8],
    mime: &str,
    kind: Kind,
    trust: &TrustConfig,
) -> VerificationReport {
    let reader = match trust.reader() {
        Ok(reader) => reader,
        Err(message) => return bad_policy(&message, kind),
    };
    let reader = match reader.with_stream(mime, Cursor::new(bytes)) {
        Ok(reader) => reader,
        Err(C2paError::JumbfNotFound) => return VerificationReport::unsigned(kind),
        Err(err) => return unreadable(&err, kind),
    };
    report_from_reader(&reader, kind)
}

/// Turns a validated c2pa-rs reader into a report.
pub(crate) fn report_from_reader(reader: &Reader, kind: Kind) -> VerificationReport {
    // A store with no active manifest carries no claim about this content.
    let Some(active) = reader.active_manifest() else {
        return VerificationReport::unsigned(kind);
    };

    let mut issues = Vec::new();
    let mut timestamp_trusted = false;
    if let Some(codes) = reader
        .validation_results()
        .and_then(|r| r.active_manifest())
    {
        for s in codes.success() {
            timestamp_trusted |= s.code() == "timeStamp.trusted";
        }
        for (list, severity) in [
            (codes.informational(), Severity::Info),
            (codes.failure(), Severity::Error),
        ] {
            for s in list {
                issues.push(Issue {
                    code: s.code().to_owned(),
                    severity,
                    message: s.explanation().unwrap_or_default().to_owned(),
                });
            }
        }
    }

    // Certificate revocation (OCSP) is not checked — requires async HTTP that is
    // unavailable in WASM without JS interop. Surface this as an informational note
    // so users know the guarantee is weaker than a full PKI validation.
    issues.push(Issue {
        code: "whence.cert.revocation_unchecked".to_owned(),
        severity: Severity::Info,
        message: "OCSP revocation was not checked; the signing certificate may have been revoked after issuance".to_owned(),
    });

    // A mismatch code means the bytes or the signed claim changed after signing.
    let mismatch = issues
        .iter()
        .any(|i| i.severity == Severity::Error && i.code.ends_with(".mismatch"));
    let state = match reader.validation_state() {
        ValidationState::Trusted => TrustState::VerifiedTrusted,
        ValidationState::Valid => TrustState::VerifiedUntrusted,
        ValidationState::Invalid if mismatch => TrustState::Tampered,
        ValidationState::Invalid => TrustState::Invalid,
    };

    let signer = active.signature_info().map(|info| Signer {
        name: info.common_name.clone().or_else(|| info.issuer.clone()),
        key_id: info.cert_serial_number.clone(),
        cert_chain: Vec::new(),
        trusted: state == TrustState::VerifiedTrusted,
        trust_anchor: None,
    });
    let timestamp = active
        .signature_info()
        .and_then(|info| info.time.clone())
        .map(|value| Timestamp {
            value,
            tsa_trusted: timestamp_trusted,
        });

    let mut edit_chain = Vec::new();
    let mut seen = HashSet::new();
    collect_edits(reader, active.label(), &mut seen, &mut edit_chain);

    VerificationReport {
        schema_version: SCHEMA_VERSION,
        state,
        kind,
        signer,
        timestamp,
        binding: None,
        edit_chain,
        issues,
        raw: serde_json::from_str(&reader.json()).unwrap_or(Value::Null),
    }
}

/// A trust policy that cannot be loaded must never silently fall back to "no policy".
pub(crate) fn bad_policy(message: &str, kind: Kind) -> VerificationReport {
    let mut report = VerificationReport::unsigned(kind);
    report.state = TrustState::Invalid;
    report.issues.push(Issue {
        code: "whence.trust.config_invalid".to_owned(),
        severity: Severity::Error,
        message: message.to_owned(),
    });
    report
}

pub(crate) fn unreadable(err: &C2paError, kind: Kind) -> VerificationReport {
    let mut report = VerificationReport::unsigned(kind);
    report.state = TrustState::Invalid;
    report.issues.push(Issue {
        code: "whence.manifest.unreadable".to_owned(),
        severity: Severity::Error,
        message: err.to_string(),
    });
    report
}

/// Walks the ingredient chain, oldest manifest first, so the result reads as a history.
fn collect_edits(
    reader: &Reader,
    label: Option<&str>,
    seen: &mut HashSet<String>,
    out: &mut Vec<Edit>,
) {
    let Some(label) = label else { return };
    if !seen.insert(label.to_owned()) {
        return; // A cyclic chain must not loop.
    }
    let Some(manifest) = reader.manifests().get(label) else {
        return;
    };
    for ingredient in manifest.ingredients() {
        collect_edits(reader, ingredient.active_manifest(), seen, out);
    }
    for assertion in manifest.assertions() {
        if !assertion.label().starts_with("c2pa.actions") {
            continue;
        }
        let Ok(value) = assertion.value() else {
            continue;
        };
        let Some(actions) = value.get("actions").and_then(Value::as_array) else {
            continue;
        };
        for action in actions {
            let text = |v: Option<&Value>| v.and_then(Value::as_str).map(str::to_owned);
            let agent = action.get("softwareAgent");
            out.push(Edit {
                action: text(action.get("action")).unwrap_or_default(),
                actor: manifest
                    .signature_info()
                    .and_then(|i| i.common_name.clone()),
                tool: text(agent).or_else(|| text(agent.and_then(|a| a.get("name")))),
                time: text(action.get("when")),
                parent_hash: None,
            });
        }
    }
}
