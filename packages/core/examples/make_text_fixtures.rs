//! Regenerates the signed text and article fixtures: `cargo run -p whence-core --example make_text_fixtures`.
//! They are signed with the c2pa-rs test certificate, which is on no trust list.

#[path = "../tests/support/sign.rs"]
mod sign;

use std::path::PathBuf;

fn main() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures");
    let article = "The council voted 7-2 on Tuesday to approve the new library budget.\n";
    let report = "# Quarterly report\n\nRevenue grew 12% in the third quarter.\n";
    std::fs::write(
        dir.join("signed.txt"),
        sign::sign(article.as_bytes(), "text/plain"),
    )
    .unwrap();
    std::fs::write(
        dir.join("signed.md"),
        sign::sign(report.as_bytes(), "text/markdown"),
    )
    .unwrap();
    std::fs::write(dir.join("unsigned.txt"), article).unwrap();

    let page = include_str!("../../../fixtures/article.html");
    let mut spec = whence_core::ArticleSpec::new("article.post");
    spec.exclude = vec![".ad".to_owned()];
    spec.urls = vec!["https://example.org/2026/budget".to_owned()];
    let manifest = whence_core::sign::sign_article(
        page,
        &spec,
        "Council approves library budget",
        &sign::cert(),
        &sign::key(),
        "es256",
    )
    .unwrap();
    std::fs::write(dir.join("article.c2pa"), manifest).unwrap();
    std::fs::write(dir.join("article-edited.html"), page.replace("7-2", "2-7")).unwrap();
}
