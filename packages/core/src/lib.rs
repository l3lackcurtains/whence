//! Whence core: provenance verification types and logic.
//!
//! Pure: no I/O and no platform APIs, so the same code runs natively, in the CLI and in WASM.

pub mod article;
pub mod media;
pub mod report;
pub mod sign;
pub mod text_c2pa;
pub mod trust;

pub use article::{
    ArticleError, ArticleSpec, Canonical, canonicalize, verify_article, verify_article_with,
};
pub use media::{verify_media, verify_media_with};
pub use text_c2pa::{is_text_mime, verify_text, verify_text_with};
pub use trust::{TrustConfig, official_source};

pub use report::{
    Binding, Edit, Issue, Kind, SCHEMA_VERSION, Severity, Signer, Timestamp, TrustState,
    VerificationReport,
};

/// Verifies `bytes` of the given MIME type, routing text to the text path and everything else to
/// the media path.
pub fn verify(bytes: &[u8], mime: &str) -> VerificationReport {
    verify_with(bytes, mime, &TrustConfig::default())
}

/// Like [`verify`], with a trust policy: a valid signature that chains to one of its anchors is
/// `verified-trusted`.
pub fn verify_with(bytes: &[u8], mime: &str, trust: &TrustConfig) -> VerificationReport {
    if is_text_mime(mime) {
        verify_text_with(bytes, mime, trust)
    } else {
        verify_media_with(bytes, mime, trust)
    }
}
