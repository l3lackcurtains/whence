mod support;

use support::sign::{cert, sign};
use whence_core::{Severity, TrustConfig, TrustState, verify_with};

/// The last certificate of the fixture chain: its root.
fn root() -> String {
    let pem = cert();
    let start = pem.rfind("-----BEGIN CERTIFICATE-----").unwrap();
    pem[start..].to_owned()
}

fn leaf() -> String {
    let pem = cert();
    let start = pem.find("-----BEGIN CERTIFICATE-----").unwrap();
    let end = pem.find("-----END CERTIFICATE-----").unwrap() + "-----END CERTIFICATE-----".len();
    pem[start..end].to_owned()
}

#[test]
fn no_policy_means_untrusted() {
    let r = verify_with(&signed_text(), "text/plain", &TrustConfig::default());
    assert_eq!(r.state, TrustState::VerifiedUntrusted, "{:?}", r.issues);
}

#[test]
fn chain_to_a_configured_anchor_is_trusted() {
    let signed = signed_text();
    let cfg = TrustConfig {
        signers: vec![root()],
        ..Default::default()
    };
    let r = verify_with(&signed, "text/plain", &cfg);
    assert_eq!(r.state, TrustState::VerifiedTrusted, "{:?}", r.issues);
    assert!(r.signer.as_ref().unwrap().trusted);
}

#[test]
fn a_tsa_anchor_does_not_trust_signers() {
    let cfg = TrustConfig {
        tsa: vec![root()],
        ..Default::default()
    };
    let r = verify_with(&signed_text(), "text/plain", &cfg);
    assert_ne!(r.state, TrustState::VerifiedTrusted, "{:?}", r.issues);
}

#[test]
fn a_directly_allowed_certificate_is_trusted() {
    let signed = signed_text();
    let cfg = TrustConfig {
        allowed: vec![leaf()],
        ..Default::default()
    };
    let r = verify_with(&signed, "text/plain", &cfg);
    assert_eq!(r.state, TrustState::VerifiedTrusted, "{:?}", r.issues);
}

#[test]
fn trust_never_rescues_a_tampered_file() {
    let signed = signed_text();
    let mut bad = signed.clone();
    let i = bad.iter().position(|b| *b == b'w').unwrap();
    bad[i] = b'W';
    let cfg = TrustConfig {
        signers: vec![root()],
        ..Default::default()
    };
    let r = verify_with(&bad, "text/plain", &cfg);
    assert_eq!(r.state, TrustState::Tampered, "{:?}", r.issues);
}

#[test]
fn malformed_policy_fails_closed() {
    let signed = signed_text();
    let cfg = TrustConfig {
        signers: vec!["not a pem".to_owned()],
        ..Default::default()
    };
    let r = verify_with(&signed, "text/plain", &cfg);
    assert_eq!(r.state, TrustState::Invalid);
    assert!(
        r.issues
            .iter()
            .any(|i| i.code == "whence.trust.config_invalid" && i.severity == Severity::Error)
    );
}

fn signed_text() -> Vec<u8> {
    sign(b"hello world", "text/plain")
}

#[test]
fn bundled_lists_match_their_recorded_hashes() {
    use sha2::{Digest, Sha256};
    let source = whence_core::official_source();
    for (name, bytes) in [
        (
            "C2PA-TRUST-LIST.pem",
            include_bytes!("../trust/C2PA-TRUST-LIST.pem").as_slice(),
        ),
        (
            "C2PA-TSA-TRUST-LIST.pem",
            include_bytes!("../trust/C2PA-TSA-TRUST-LIST.pem").as_slice(),
        ),
    ] {
        let hash: String = Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        assert_eq!(
            source["files"][name].as_str(),
            Some(hash.as_str()),
            "{name}"
        );
    }
    assert_eq!(source["commit"].as_str().map(str::len), Some(40));
}

#[test]
fn the_official_list_loads_and_does_not_trust_the_test_signer() {
    let r = verify_with(&signed_text(), "text/plain", &TrustConfig::official());
    assert_eq!(r.state, TrustState::VerifiedUntrusted, "{:?}", r.issues);
    assert!(
        r.issues
            .iter()
            .all(|i| i.code != "whence.trust.config_invalid")
    );
}
