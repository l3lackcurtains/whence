mod support;

use support::sign::{cert, key};
use whence_core::article::{COVERAGE_WARN_BELOW, MAX_MANIFEST_BYTES};
use whence_core::sign::sign_article;
use whence_core::{ArticleSpec, Kind, Severity, TrustState, verify_article};

const PAGE: &str = r#"<!doctype html><html><head><title>t</title></head><body>
<nav>Home · News · About</nav>
<article class="post">
  <h1>Council approves library budget</h1>
  <p>The council voted <b>7-2</b> on Tuesday to approve the budget.</p>
  <p>Opening hours were not discussed.</p>
  <div class="ad">Buy shoes now</div>
</article>
<footer>© 2026 Example</footer>
</body></html>"#;

fn spec() -> ArticleSpec {
    let mut s = ArticleSpec::new("article.post");
    s.exclude = vec![".ad".to_owned()];
    s.urls = vec!["https://example.org/2026/budget".to_owned()];
    s
}

fn manifest(html: &str, spec: &ArticleSpec) -> Vec<u8> {
    sign_article(html, spec, "article", &cert(), &key(), "es256").expect("sign")
}

fn codes(r: &whence_core::VerificationReport) -> Vec<&str> {
    r.issues.iter().map(|i| i.code.as_str()).collect()
}

const URL: &str = "https://example.org/2026/budget";

#[test]
fn signed_article_verifies_as_untrusted_signer() {
    let m = manifest(PAGE, &spec());
    let r = verify_article(PAGE, &m, Some(URL));
    assert_eq!(r.kind, Kind::Article);
    assert_eq!(r.state, TrustState::VerifiedUntrusted, "{:?}", r.issues);
    assert!(codes(&r).contains(&"whence.article.url_matched"));
    assert!(r.signer.is_some());
}

#[test]
fn markup_changes_that_keep_the_text_still_verify() {
    let m = manifest(PAGE, &spec());
    let restyled = PAGE
        .replace("<b>7-2</b>", "<strong>7-2</strong>")
        .replace(
            "<article class=\"post\">",
            "<article class=\"post\" data-x=\"1\">",
        )
        .replace("Buy shoes now", "Different advert text");
    let r = verify_article(&restyled, &m, Some(URL));
    assert_eq!(r.state, TrustState::VerifiedUntrusted, "{:?}", r.issues);
}

#[test]
fn changing_signed_text_is_tampered() {
    let m = manifest(PAGE, &spec());
    let edited = PAGE.replace("7-2", "2-7");
    let r = verify_article(&edited, &m, Some(URL));
    assert_eq!(r.state, TrustState::Tampered, "{:?}", r.issues);
}

#[test]
fn injecting_text_inside_the_region_is_tampered() {
    let m = manifest(PAGE, &spec());
    let injected = PAGE.replace("<h1>", "<p>BREAKING: resign now</p><h1>");
    assert_eq!(
        verify_article(&injected, &m, Some(URL)).state,
        TrustState::Tampered
    );
}

#[test]
fn text_hidden_by_css_inside_the_region_is_still_detected() {
    let m = manifest(PAGE, &spec());
    let injected = PAGE.replace("<h1>", "<p style=\"display:none\">hidden claim</p><h1>");
    assert_eq!(
        verify_article(&injected, &m, Some(URL)).state,
        TrustState::Tampered
    );
}

#[test]
fn text_added_outside_the_region_verifies_but_coverage_reports_it() {
    let m = manifest(PAGE, &spec());
    let banner = format!(
        "<div>{}</div>",
        "BREAKING: the mayor has resigned and everyone should panic immediately. ".repeat(4)
    );
    let page = PAGE.replace("<nav>", &format!("{banner}<nav>"));
    let r = verify_article(&page, &m, Some(URL));
    assert_eq!(r.state, TrustState::VerifiedUntrusted);
    let cov = r
        .issues
        .iter()
        .find(|i| i.code == "whence.article.coverage")
        .unwrap();
    assert_eq!(cov.severity, Severity::Warning, "{}", cov.message);
    let coverage = r.raw["article"]["coverage"].as_f64().unwrap();
    assert!(coverage < COVERAGE_WARN_BELOW, "{coverage}");
}

#[test]
fn replayed_on_another_url_is_invalid() {
    let m = manifest(PAGE, &spec());
    let r = verify_article(PAGE, &m, Some("https://evil.example/copy"));
    assert_eq!(r.state, TrustState::Invalid);
    assert!(codes(&r).contains(&"whence.article.url_mismatch"));
}

#[test]
fn unknown_url_is_reported_not_assumed() {
    let m = manifest(PAGE, &spec());
    let r = verify_article(PAGE, &m, None);
    assert_eq!(r.state, TrustState::VerifiedUntrusted);
    assert!(codes(&r).contains(&"whence.article.url_unchecked"));
}

#[test]
fn a_tampered_result_stays_tampered_when_the_url_also_mismatches() {
    let m = manifest(PAGE, &spec());
    let r = verify_article(
        &PAGE.replace("7-2", "2-7"),
        &m,
        Some("https://evil.example/"),
    );
    assert_eq!(r.state, TrustState::Tampered);
}

#[test]
fn selector_that_no_longer_matches_is_invalid() {
    let m = manifest(PAGE, &spec());
    let page = PAGE.replace("class=\"post\"", "class=\"other\"");
    let r = verify_article(&page, &m, Some(URL));
    assert_eq!(r.state, TrustState::Invalid);
    assert!(codes(&r).contains(&"whence.article.selector_no_match"));
}

#[test]
fn a_second_matching_element_is_invalid_not_a_choice() {
    let m = manifest(PAGE, &spec());
    let page = PAGE.replace(
        "</body>",
        "<article class=\"post\">Another</article></body>",
    );
    let r = verify_article(&page, &m, Some(URL));
    assert_eq!(r.state, TrustState::Invalid);
    assert!(codes(&r).contains(&"whence.article.selector_ambiguous"));
}

#[test]
fn a_manifest_that_is_not_an_article_manifest_is_invalid() {
    // A valid text manifest without the article assertion.
    let plain = support::sign::sign(b"hello", "text/plain");
    let r = verify_article(PAGE, &plain, None);
    assert!(
        matches!(r.state, TrustState::Invalid | TrustState::Unsigned),
        "{:?}",
        r.state
    );
    assert!(!r.state.is_trusted());
}

#[test]
fn garbage_and_oversized_manifests_never_verify() {
    for m in [&b""[..], b"not a manifest", &[0u8; 64][..]] {
        let r = verify_article(PAGE, m, None);
        assert!(!matches!(
            r.state,
            TrustState::VerifiedTrusted | TrustState::VerifiedUntrusted
        ));
    }
    let big = vec![0u8; MAX_MANIFEST_BYTES + 1];
    let r = verify_article(PAGE, &big, None);
    assert_eq!(r.state, TrustState::Invalid);
    assert!(codes(&r).contains(&"whence.article.manifest_too_large"));
}

#[test]
fn truncated_manifests_never_verify() {
    let m = manifest(PAGE, &spec());
    for cut in [m.len() / 4, m.len() / 2, m.len() - 1] {
        let r = verify_article(PAGE, &m[..cut], Some(URL));
        assert!(
            !matches!(
                r.state,
                TrustState::VerifiedTrusted | TrustState::VerifiedUntrusted
            ),
            "{cut}: {:?}",
            r.state
        );
    }
}

#[test]
fn flipping_any_manifest_byte_never_yields_a_trusted_result() {
    let m = manifest(PAGE, &spec());
    for i in (0..m.len()).step_by(37) {
        let mut bad = m.clone();
        bad[i] ^= 0x55;
        let r = verify_article(PAGE, &bad, Some(URL));
        assert!(!r.state.is_trusted(), "byte {i}: {:?}", r.state);
    }
}

#[test]
fn signing_refuses_a_selection_verification_would_reject() {
    let err = sign_article(
        PAGE,
        &ArticleSpec::new("section"),
        "t",
        &cert(),
        &key(),
        "es256",
    );
    assert!(err.is_err());
}
