use std::path::PathBuf;
use std::process::{Command, Output};

fn verify(name: &str) -> Output {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures")
        .join(name);
    Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("verify")
        .arg(path)
        .output()
        .unwrap()
}

fn state(out: &Output) -> String {
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).expect("report json");
    v["state"].as_str().unwrap().to_owned()
}

#[test]
fn signed_image_prints_report_and_exits_zero() {
    let out = verify("CA.jpg");
    assert_eq!(out.status.code(), Some(0));
    assert_eq!(state(&out), "verified-untrusted");
}

#[test]
fn unsigned_image_exits_ten() {
    let out = verify("no_manifest.jpg");
    assert_eq!(out.status.code(), Some(10));
    assert_eq!(state(&out), "unsigned");
}

#[test]
fn missing_file_is_an_error_not_a_verdict() {
    let out = verify("does-not-exist.jpg");
    assert_eq!(out.status.code(), Some(1));
    assert!(
        out.stdout.is_empty(),
        "must not print a report it did not produce"
    );
}

#[test]
fn unsupported_type_is_an_error_not_a_verdict() {
    let out = Command::new(env!("CARGO_BIN_EXE_whn"))
        .args(["verify", "x.unknown"])
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(out.stdout.is_empty());
}

#[test]
fn signed_text_is_verified_untrusted() {
    let out = verify("signed.txt");
    assert_eq!(out.status.code(), Some(0));
    assert_eq!(state(&out), "verified-untrusted");
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap();
    assert_eq!(v["kind"], "text");
}

#[test]
fn unsigned_text_exits_ten() {
    let out = verify("unsigned.txt");
    assert_eq!(out.status.code(), Some(10));
}

#[test]
fn signed_markdown_is_verified_untrusted() {
    assert_eq!(state(&verify("signed.md")), "verified-untrusted");
}

fn fixture(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures")
        .join(name)
}

fn article(html: &str, url: Option<&str>) -> Output {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_whn"));
    cmd.arg("verify-article")
        .arg(fixture(html))
        .arg(fixture("article.c2pa"));
    if let Some(url) = url {
        cmd.args(["--url", url]);
    }
    cmd.output().unwrap()
}

const URL: &str = "https://example.org/2026/budget";

#[test]
fn signed_article_is_verified_untrusted() {
    let out = article("article.html", Some(URL));
    assert_eq!(out.status.code(), Some(0));
    assert_eq!(state(&out), "verified-untrusted");
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap();
    assert_eq!(v["kind"], "article");
}

#[test]
fn edited_article_exits_twelve() {
    let out = article("article-edited.html", Some(URL));
    assert_eq!(out.status.code(), Some(12));
    assert_eq!(state(&out), "tampered");
}

#[test]
fn article_on_another_url_exits_eleven() {
    let out = article("article.html", Some("https://evil.example/copy"));
    assert_eq!(out.status.code(), Some(11));
    assert_eq!(state(&out), "invalid");
}

#[test]
fn sign_article_then_verify_round_trip() {
    let dir = std::env::temp_dir().join(format!("whence-cli-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let manifest = dir.join("page.c2pa");
    let sign = Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("sign-article")
        .arg(fixture("article.html"))
        .args([
            "--selector",
            "article.post",
            "--exclude",
            ".ad",
            "--url",
            URL,
        ])
        .arg("--cert")
        .arg(fixture("certs/es256.pub"))
        .arg("--key")
        .arg(fixture("certs/es256.pem"))
        .arg("-o")
        .arg(&manifest)
        .output()
        .unwrap();
    assert_eq!(
        sign.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&sign.stderr)
    );

    let ok = Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("verify-article")
        .arg(fixture("article.html"))
        .arg(&manifest)
        .args(["--url", URL])
        .output()
        .unwrap();
    assert_eq!(state(&ok), "verified-untrusted");
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn sign_article_refuses_a_selector_that_matches_nothing() {
    let out = Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("sign-article")
        .arg(fixture("article.html"))
        .args(["--selector", "section.nope"])
        .arg("--cert")
        .arg(fixture("certs/es256.pub"))
        .arg("--key")
        .arg(fixture("certs/es256.pem"))
        .arg("-o")
        .arg(std::env::temp_dir().join("whence-never-written.c2pa"))
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(out.stdout.is_empty());
}

#[test]
fn trust_flag_makes_the_signed_article_trusted() {
    let out = Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("verify-article")
        .arg(fixture("article.html"))
        .arg(fixture("article.c2pa"))
        .args(["--url", URL])
        .arg("--trust")
        .arg(fixture("certs/es256-root.pem"))
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(0));
    assert_eq!(state(&out), "verified-trusted");
}

#[test]
fn unreadable_trust_file_is_an_error_not_a_verdict() {
    let out = Command::new(env!("CARGO_BIN_EXE_whn"))
        .arg("verify")
        .arg(fixture("signed.txt"))
        .args(["--trust", "no-such-file.pem"])
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(out.stdout.is_empty());
}
