mod support;

use support::sign::sign;
use whence_core::{Kind, TrustState, verify, verify_text};

const PLAIN: &str = "text/plain";
const MARKDOWN: &str = "text/markdown";
const ARTICLE: &str = "The council voted 7-2 on Tuesday.\nCafé opening hours were not discussed.\n";

fn flip_first(text: &str, from: &str, to: &str) -> String {
    assert!(text.contains(from));
    text.replacen(from, to, 1)
}

#[test]
fn unsigned_plain_text_is_unsigned() {
    let r = verify_text(ARTICLE.as_bytes(), PLAIN);
    assert_eq!(r.state, TrustState::Unsigned);
    assert_eq!(r.kind, Kind::Text);
}

#[test]
fn signed_plain_text_is_verified_untrusted() {
    let signed = sign(ARTICLE.as_bytes(), PLAIN);
    let r = verify_text(&signed, PLAIN);
    assert_eq!(r.state, TrustState::VerifiedUntrusted, "{:?}", r.issues);
    assert_eq!(r.kind, Kind::Text);
    assert!(r.signer.as_ref().is_some_and(|s| !s.trusted));
}

#[test]
fn editing_signed_plain_text_is_tampered() {
    let signed = String::from_utf8(sign(ARTICLE.as_bytes(), PLAIN)).unwrap();
    let edited = flip_first(&signed, "7-2", "2-7");
    let r = verify_text(edited.as_bytes(), PLAIN);
    assert_eq!(r.state, TrustState::Tampered, "{:?}", r.issues);
    assert!(!r.state.is_trusted());
}

#[test]
fn appending_to_signed_plain_text_is_not_verified() {
    let signed = String::from_utf8(sign(ARTICLE.as_bytes(), PLAIN)).unwrap();
    // Text added before the wrapper changes what was signed.
    let edited = format!("BREAKING: {signed}");
    let r = verify_text(edited.as_bytes(), PLAIN);
    assert!(!matches!(
        r.state,
        TrustState::VerifiedTrusted | TrustState::VerifiedUntrusted
    ));
}

#[test]
fn two_wrappers_are_rejected_not_resolved() {
    let a = String::from_utf8(sign(ARTICLE.as_bytes(), PLAIN)).unwrap();
    let b = String::from_utf8(sign("A different story.\n".as_bytes(), PLAIN)).unwrap();
    // Keep the first signed text intact and graft the second story's wrapper onto it.
    let wrapper_of_b = &b["A different story.\n".len()..];
    let both = format!("{a}{wrapper_of_b}");
    let r = verify_text(both.as_bytes(), PLAIN);
    assert_eq!(r.state, TrustState::Invalid);
    assert!(
        r.issues
            .iter()
            .any(|i| i.code == "manifest.text.multipleWrappers")
    );
}

#[test]
fn invalid_utf8_is_invalid_not_a_panic() {
    let r = verify_text(&[0xFF, 0xFE, 0xFA], PLAIN);
    assert_eq!(r.state, TrustState::Invalid);
    assert!(r.issues.iter().any(|i| i.code == "whence.text.not_utf8"));
}

#[test]
fn signed_markdown_verifies_and_edits_are_tampered() {
    let doc = "# Report\n\nRevenue grew 12% in Q3.\n";
    let signed = String::from_utf8(sign(doc.as_bytes(), MARKDOWN)).unwrap();
    let ok = verify_text(signed.as_bytes(), MARKDOWN);
    assert_eq!(ok.state, TrustState::VerifiedUntrusted, "{:?}", ok.issues);

    let edited = flip_first(&signed, "12%", "21%");
    let bad = verify_text(edited.as_bytes(), MARKDOWN);
    assert_eq!(bad.state, TrustState::Tampered, "{:?}", bad.issues);
}

#[test]
fn verify_routes_by_mime() {
    let signed = sign(ARTICLE.as_bytes(), PLAIN);
    assert_eq!(verify(&signed, PLAIN).kind, Kind::Text);
    let jpeg = std::fs::read(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/no_manifest.jpg"),
    )
    .unwrap();
    assert_eq!(verify(&jpeg, "image/jpeg").kind, Kind::Media);
}

#[test]
fn garbage_after_a_signed_text_never_looks_trusted() {
    let mut signed = sign(ARTICLE.as_bytes(), PLAIN);
    for cut in [signed.len() / 2, signed.len() - 3] {
        let r = verify_text(&signed[..cut.min(signed.len())], PLAIN);
        assert!(!r.state.is_trusted(), "{cut}: {:?}", r.state);
    }
    signed.clear();
    assert_eq!(verify_text(&signed, PLAIN).state, TrustState::Unsigned);
}

/// Known limit: c2pa-rs hashes raw bytes, while the specification hashes NFC-normalized text.
/// A signed text that is later re-normalized (for example NFD by a text editor) therefore fails
/// verification. That is wrong but safe: it fails closed, never trusted.
#[test]
fn renormalized_text_fails_closed() {
    let signed = String::from_utf8(sign(ARTICLE.as_bytes(), PLAIN)).unwrap();
    let nfd = signed.replace('\u{00E9}', "e\u{0301}");
    assert_ne!(nfd, signed);
    let r = verify_text(nfd.as_bytes(), PLAIN);
    assert!(!matches!(
        r.state,
        TrustState::VerifiedTrusted | TrustState::VerifiedUntrusted
    ));
}
