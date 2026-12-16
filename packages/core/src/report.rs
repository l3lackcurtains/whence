//! The normalized result every verification path produces.

use serde::{Deserialize, Serialize};
#[cfg(feature = "ts")]
use ts_rs::TS;

/// Bumped when the serialized shape of [`VerificationReport`] changes.
pub const SCHEMA_VERSION: u32 = 1;

/// How far a piece of content's provenance can be trusted. Drives all UI.
///
/// Ordered from least to most trusted; see [`TrustState::combine`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
#[serde(rename_all = "kebab-case")]
pub enum TrustState {
    /// Signature valid, content hash matches, signer is on a trust list.
    VerifiedTrusted,
    /// Signature valid, content hash matches, signer is not on a trust list.
    VerifiedUntrusted,
    /// No manifest found. Manifests are often stripped, so this is not "fake".
    Unsigned,
    /// Malformed manifest, expired or revoked certificate, bad timestamp.
    Invalid,
    /// Content hash or signature does not match.
    Tampered,
}

impl TrustState {
    /// Higher means less trusted.
    fn rank(self) -> u8 {
        match self {
            Self::VerifiedTrusted => 0,
            Self::VerifiedUntrusted => 1,
            Self::Unsigned => 2,
            Self::Invalid => 3,
            Self::Tampered => 4,
        }
    }

    /// The state of two items taken together: the less trusted one wins, so a result is never
    /// better than its weakest part.
    pub fn combine(self, other: Self) -> Self {
        if other.rank() > self.rank() {
            other
        } else {
            self
        }
    }

    /// Only a fully verified, trusted result may be shown as good.
    pub fn is_trusted(self) -> bool {
        self == Self::VerifiedTrusted
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
#[serde(rename_all = "kebab-case")]
pub enum Kind {
    Media,
    Text,
    Article,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
#[serde(rename_all = "kebab-case")]
pub enum Severity {
    Info,
    Warning,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct Signer {
    pub name: Option<String>,
    pub key_id: Option<String>,
    /// PEM or base64 DER, leaf first.
    pub cert_chain: Vec<String>,
    pub trusted: bool,
    pub trust_anchor: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct Timestamp {
    /// RFC 3339.
    pub value: String,
    pub tsa_trusted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct Binding {
    pub alg: String,
    pub expected: String,
    pub actual: String,
    pub matches: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct Edit {
    pub action: String,
    pub actor: Option<String>,
    pub tool: Option<String>,
    pub time: Option<String>,
    pub parent_hash: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct Issue {
    /// Raw status code, for example a C2PA validation code, kept verbatim.
    pub code: String,
    pub severity: Severity,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS))]
#[cfg_attr(feature = "ts", ts(export))]
pub struct VerificationReport {
    pub schema_version: u32,
    pub state: TrustState,
    pub kind: Kind,
    pub signer: Option<Signer>,
    pub timestamp: Option<Timestamp>,
    pub binding: Option<Binding>,
    pub edit_chain: Vec<Edit>,
    pub issues: Vec<Issue>,
    /// The unprocessed source data, for the report viewer's detail pane.
    #[cfg_attr(feature = "ts", ts(type = "unknown"))]
    pub raw: serde_json::Value,
}

impl VerificationReport {
    /// A report for content with no manifest.
    pub fn unsigned(kind: Kind) -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            state: TrustState::Unsigned,
            kind,
            signer: None,
            timestamp: None,
            binding: None,
            edit_chain: Vec::new(),
            issues: Vec::new(),
            raw: serde_json::Value::Null,
        }
    }
}

#[cfg(test)]
#[cfg(feature = "ts")]
mod ts_export {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn export_bindings() {
        VerificationReport::export_all_to("../../apps/web/src/bindings").unwrap();
    }
}
