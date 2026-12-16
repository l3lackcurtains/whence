//! Trust policy: which certificate authorities make a valid signature *trusted*.
//!
//! The core ships no trust list. The caller supplies PEM bundles (for example the C2PA
//! conformance list, fetched and pinned by the application), so verification stays pure and
//! the policy is visible. With an empty config nothing is trusted and results top out at
//! `verified-untrusted`.

use c2pa::{Context, Reader};
use serde::{Deserialize, Serialize};
use serde_json::json;

/// PEM bundles of trust anchors, by purpose.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TrustConfig {
    /// Certificate authorities whose signing certificates are trusted.
    #[serde(default)]
    pub signers: Vec<String>,
    /// Time-stamping authorities that are trusted.
    #[serde(default)]
    pub tsa: Vec<String>,
    /// Individual signing certificates trusted directly, without a CA (not C2PA-conformant).
    #[serde(default)]
    pub allowed: Vec<String>,
}

const OFFICIAL_SIGNERS: &str = include_str!("../trust/C2PA-TRUST-LIST.pem");
const OFFICIAL_TSA: &str = include_str!("../trust/C2PA-TSA-TRUST-LIST.pem");
const OFFICIAL_SOURCE: &str = include_str!("../trust/SOURCE.json");

/// Where the bundled snapshot came from: upstream commit, its date and the file hashes.
pub fn official_source() -> serde_json::Value {
    serde_json::from_str(OFFICIAL_SOURCE).unwrap_or(serde_json::Value::Null)
}

impl TrustConfig {
    /// The official C2PA signer and time-stamp trust lists, as of the bundled snapshot (see
    /// [`official_source`]). The snapshot is refreshed by a reviewed pull request, so a verifier
    /// build always reports against a known list.
    pub fn official() -> Self {
        Self {
            signers: vec![OFFICIAL_SIGNERS.to_owned()],
            tsa: vec![OFFICIAL_TSA.to_owned()],
            allowed: Vec::new(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.signers.is_empty() && self.tsa.is_empty() && self.allowed.is_empty()
    }

    /// A c2pa-rs reader configured with this policy. If the policy cannot be loaded (for
    /// example malformed PEM), returns the error message and the caller must fail closed.
    pub(crate) fn reader(&self) -> Result<Reader, String> {
        if self.is_empty() {
            return Ok(Reader::default());
        }
        // c2pa-rs skips text it cannot parse, which would silently trust nothing; refuse instead.
        for pem in self.signers.iter().chain(&self.tsa).chain(&self.allowed) {
            if !pem.contains("-----BEGIN CERTIFICATE-----") {
                return Err("a trust list entry is not a PEM certificate bundle".to_owned());
            }
        }
        let mut anchors = Vec::new();
        for (list, kind) in [(&self.signers, "manifest"), (&self.tsa, "tsa")] {
            if !list.is_empty() {
                anchors.push(json!({ "trust_anchors": list.join("\n"), "trust_kind": kind }));
            }
        }
        if !self.allowed.is_empty() {
            anchors.push(json!({
                "trust_anchors": "",
                "trust_kind": "manifest",
                "allowed_list": self.allowed.join("\n"),
            }));
        }
        let context = Context::new()
            .with_settings(json!({ "trust": { "anchors": anchors } }))
            .map_err(|e| format!("trust configuration rejected: {e}"))?;
        Ok(Reader::from_context(context))
    }
}
