use std::path::PathBuf;

use whence_core::{Severity, TrustState, verify_media};

fn fixture(name: &str) -> Vec<u8> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures")
        .join(name);
    std::fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

const JPEG: &str = "image/jpeg";

#[test]
fn image_without_manifest_is_unsigned() {
    let r = verify_media(&fixture("no_manifest.jpg"), JPEG);
    assert_eq!(r.state, TrustState::Unsigned);
    assert!(r.signer.is_none() && r.issues.is_empty());
}

#[test]
fn signed_image_with_unlisted_signer_is_verified_untrusted() {
    let r = verify_media(&fixture("CA.jpg"), JPEG);
    let mut shown = r.clone();
    shown.raw = serde_json::Value::Null;
    eprintln!("{}", serde_json::to_string_pretty(&shown).unwrap());
    // Test certificates are not on any trust list, so this must never be shown as trusted.
    assert_eq!(r.state, TrustState::VerifiedUntrusted);
    assert!(
        r.signer
            .as_ref()
            .is_some_and(|s| !s.trusted && s.name.is_some())
    );
    assert!(r.timestamp.is_some() || r.signer.is_some());
    assert!(
        r.issues
            .iter()
            .any(|i| i.code == "signingCredential.untrusted")
    );
    assert!(
        !r.edit_chain.is_empty(),
        "actions should become the edit chain"
    );
}

#[test]
fn changed_pixels_are_tampered() {
    let mut bytes = fixture("CA.jpg");
    let at = bytes.len() - 200; // inside the image data, after the manifest
    bytes[at] ^= 0xFF;
    let r = verify_media(&bytes, JPEG);
    assert_eq!(r.state, TrustState::Tampered, "{:?}", r.issues);
    assert!(
        r.issues
            .iter()
            .any(|i| i.severity == Severity::Error && i.code.ends_with(".mismatch"))
    );
    assert!(!r.state.is_trusted());
}

#[test]
fn garbage_never_panics_or_looks_signed() {
    for bytes in [
        &b""[..],
        b"not an image",
        &[0xFF, 0xD8, 0xFF, 0xE1, 0x00][..],
    ] {
        let r = verify_media(bytes, JPEG);
        assert!(
            matches!(r.state, TrustState::Unsigned | TrustState::Invalid),
            "{:?}",
            r.state
        );
    }
}

#[test]
fn truncating_a_signed_image_never_verifies() {
    let full = fixture("CA.jpg");
    for cut in [full.len() / 4, full.len() / 2, full.len() - 1] {
        let r = verify_media(&full[..cut], JPEG);
        assert!(
            !r.state.is_trusted() && r.state != TrustState::VerifiedUntrusted,
            "{cut}: {:?}",
            r.state
        );
    }
}
