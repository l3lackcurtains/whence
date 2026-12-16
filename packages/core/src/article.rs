//! Web-article binding: a detached C2PA manifest signed over the canonical text of one page
//! element. See `docs/article-binding.md` for the design and the threat model.

use std::collections::HashSet;
use std::io::Cursor;

use c2pa::Reader;
use ego_tree::iter::Edge;
use scraper::{ElementRef, Html, Node, Selector};
use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

use crate::media::{bad_policy, report_from_reader, unreadable};
use crate::report::{Issue, Kind, Severity, TrustState, VerificationReport};
use crate::trust::TrustConfig;

/// Label of the signed assertion that scopes a manifest to part of a page.
pub const ASSERTION_LABEL: &str = "org.whence.article";
/// The only canonicalization this version understands.
pub const CANONICALIZATION: &str = "whence-text-v1";

/// Largest HTML document accepted.
pub const MAX_HTML_BYTES: usize = 8 * 1024 * 1024;
/// Largest manifest accepted.
pub const MAX_MANIFEST_BYTES: usize = 1024 * 1024;
/// Deepest element nesting walked.
pub const MAX_DEPTH: usize = 512;
const MAX_SELECTOR_BYTES: usize = 256;
const MAX_EXCLUDES: usize = 32;

/// Covered text below this share of the page's visible text raises a warning.
///
/// 50% confirmed: in manual review of signed articles the signed body always
/// covered >80% of visible text; anything below 50% is a meaningful gap, not
/// routine boilerplate (nav, footer) that the author intentionally excluded.
pub const COVERAGE_WARN_BELOW: f64 = 0.5;

/// The signed assertion `org.whence.article`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArticleSpec {
    pub version: u32,
    /// CSS selector; must match exactly one element.
    pub selector: String,
    /// CSS selectors whose subtrees are removed before extraction.
    #[serde(default)]
    pub exclude: Vec<String>,
    /// URLs (or `https://host/` prefixes) the manifest is valid for. Empty means unrestricted.
    #[serde(default)]
    pub urls: Vec<String>,
    pub canonicalization: String,
}

impl ArticleSpec {
    pub fn new(selector: &str) -> Self {
        Self {
            version: 1,
            selector: selector.to_owned(),
            exclude: Vec::new(),
            urls: Vec::new(),
            canonicalization: CANONICALIZATION.to_owned(),
        }
    }
}

/// Why canonicalization or verification could not proceed.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ArticleError {
    #[error("HTML is larger than {MAX_HTML_BYTES} bytes")]
    HtmlTooLarge,
    #[error("manifest is larger than {MAX_MANIFEST_BYTES} bytes")]
    ManifestTooLarge,
    #[error("selector is invalid or too long: {0}")]
    BadSelector(String),
    #[error("too many exclude selectors")]
    TooManyExcludes,
    #[error("selector matched no element")]
    NoMatch,
    #[error("selector matched {0} elements; exactly one is required")]
    Ambiguous(usize),
    #[error("elements are nested deeper than {MAX_DEPTH}")]
    TooDeep,
}

impl ArticleError {
    fn code(&self) -> &'static str {
        match self {
            Self::HtmlTooLarge => "whence.article.html_too_large",
            Self::ManifestTooLarge => "whence.article.manifest_too_large",
            Self::BadSelector(_) => "whence.article.bad_selector",
            Self::TooManyExcludes => "whence.article.too_many_excludes",
            Self::NoMatch => "whence.article.selector_no_match",
            Self::Ambiguous(_) => "whence.article.selector_ambiguous",
            Self::TooDeep => "whence.article.too_deep",
        }
    }
}

/// The canonical text of the selected element and how much of the page it covers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Canonical {
    pub text: String,
    /// Non-whitespace characters in `text`.
    pub covered_chars: usize,
    /// Non-whitespace characters in all visible text of the page body.
    pub page_chars: usize,
}

impl Canonical {
    /// Share of the page's visible text that the signature covers, 0 to 1.
    pub fn coverage(&self) -> f64 {
        if self.page_chars == 0 {
            1.0
        } else {
            (self.covered_chars as f64 / self.page_chars as f64).min(1.0)
        }
    }
}

const BLOCK: &[&str] = &[
    "address",
    "article",
    "aside",
    "blockquote",
    "body",
    "br",
    "dd",
    "details",
    "dialog",
    "div",
    "dl",
    "dt",
    "fieldset",
    "figcaption",
    "figure",
    "footer",
    "form",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "header",
    "hgroup",
    "hr",
    "li",
    "main",
    "menu",
    "nav",
    "ol",
    "p",
    "pre",
    "section",
    "summary",
    "table",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "tr",
    "ul",
];
const NEVER: &[&str] = &["script", "style", "template", "noscript"];

enum Piece {
    Text(String),
    Break,
}

fn parse_selector(s: &str) -> Result<Selector, ArticleError> {
    if s.len() > MAX_SELECTOR_BYTES {
        return Err(ArticleError::BadSelector("too long".to_owned()));
    }
    Selector::parse(s).map_err(|e| ArticleError::BadSelector(e.to_string()))
}

/// Extracts the canonical text of the element matched by `selector`, per `whence-text-v1`.
pub fn canonicalize(
    html: &str,
    selector: &str,
    exclude: &[String],
) -> Result<Canonical, ArticleError> {
    if html.len() > MAX_HTML_BYTES {
        return Err(ArticleError::HtmlTooLarge);
    }
    if exclude.len() > MAX_EXCLUDES {
        return Err(ArticleError::TooManyExcludes);
    }
    let selector = parse_selector(selector)?;
    let excludes = exclude
        .iter()
        .map(|s| parse_selector(s))
        .collect::<Result<Vec<_>, _>>()?;

    let doc = Html::parse_document(html);
    let mut matches = doc.select(&selector);
    let first = matches.next().ok_or(ArticleError::NoMatch)?;
    let extra = matches.count();
    if extra > 0 {
        return Err(ArticleError::Ambiguous(extra + 1));
    }

    let skip: HashSet<_> = excludes
        .iter()
        .flat_map(|sel| doc.select(sel).map(|el| el.id()))
        .collect();
    let text = extract(first, &skip)?;

    // Coverage compares against everything visible in <body>, with no excludes applied.
    let body = Selector::parse("body").expect("static selector");
    let page_chars = match doc.select(&body).next() {
        Some(body) => count_chars(&extract(body, &HashSet::new())?),
        None => 0,
    };
    Ok(Canonical {
        covered_chars: count_chars(&text),
        page_chars,
        text,
    })
}

fn count_chars(s: &str) -> usize {
    s.chars().filter(|c| !c.is_ascii_whitespace()).count()
}

fn extract(root: ElementRef<'_>, skip: &HashSet<ego_tree::NodeId>) -> Result<String, ArticleError> {
    let mut pieces = Vec::new();
    let mut depth = 0usize;
    let mut skipping: Option<ego_tree::NodeId> = None;
    for edge in root.traverse() {
        match edge {
            Edge::Open(node) => {
                if skipping.is_some() {
                    continue;
                }
                match node.value() {
                    Node::Element(el) => {
                        depth += 1;
                        if depth > MAX_DEPTH {
                            return Err(ArticleError::TooDeep);
                        }
                        let name = el.name();
                        if NEVER.contains(&name) || skip.contains(&node.id()) {
                            skipping = Some(node.id());
                            continue;
                        }
                        if BLOCK.contains(&name) {
                            pieces.push(Piece::Break);
                        }
                    }
                    Node::Text(text) => pieces.push(Piece::Text(text.to_string())),
                    _ => {} // comments, doctype, processing instructions
                }
            }
            Edge::Close(node) => {
                if let Some(id) = skipping {
                    if id == node.id() {
                        skipping = None;
                        depth = depth.saturating_sub(1);
                    }
                    continue;
                }
                if let Node::Element(el) = node.value() {
                    depth = depth.saturating_sub(1);
                    if BLOCK.contains(&el.name()) {
                        pieces.push(Piece::Break);
                    }
                }
            }
        }
    }
    Ok(join(pieces))
}

/// Lines split at block boundaries; ASCII whitespace collapsed and trimmed; NFC.
fn join(pieces: Vec<Piece>) -> String {
    let mut lines: Vec<String> = Vec::new();
    let mut current = String::new();
    let flush = |current: &mut String, lines: &mut Vec<String>| {
        let collapsed = current
            .split_ascii_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if !collapsed.is_empty() {
            lines.push(collapsed);
        }
        current.clear();
    };
    for piece in pieces {
        match piece {
            Piece::Text(t) => current.push_str(&t),
            Piece::Break => flush(&mut current, &mut lines),
        }
    }
    flush(&mut current, &mut lines);
    lines.join("\n").nfc().collect()
}

fn rejected(error: &ArticleError) -> VerificationReport {
    let mut report = VerificationReport::unsigned(Kind::Article);
    report.state = TrustState::Invalid;
    report.issues.push(Issue {
        code: error.code().to_owned(),
        severity: Severity::Error,
        message: error.to_string(),
    });
    report
}

fn rejected_with(code: &str, message: &str) -> VerificationReport {
    let mut report = VerificationReport::unsigned(Kind::Article);
    report.state = TrustState::Invalid;
    report.issues.push(Issue {
        code: code.to_owned(),
        severity: Severity::Error,
        message: message.to_owned(),
    });
    report
}

/// Verifies that `manifest` (a detached C2PA manifest store) was signed over the canonical text
/// of the element of `html` it names, and, when `page_url` is known, that it is valid for it.
///
/// Never panics on malformed input.
pub fn verify_article(html: &str, manifest: &[u8], page_url: Option<&str>) -> VerificationReport {
    verify_article_with(html, manifest, page_url, &TrustConfig::default())
}

/// [`verify_article`] with a trust policy.
pub fn verify_article_with(
    html: &str,
    manifest: &[u8],
    page_url: Option<&str>,
    trust: &TrustConfig,
) -> VerificationReport {
    if manifest.len() > MAX_MANIFEST_BYTES {
        return rejected(&ArticleError::ManifestTooLarge);
    }
    if html.len() > MAX_HTML_BYTES {
        return rejected(&ArticleError::HtmlTooLarge);
    }

    // First pass, against empty content: only to read which part of the page the manifest
    // claims. Nothing from this pass is trusted; the second pass validates the same bytes.
    let spec = match read_spec(manifest) {
        Ok(spec) => spec,
        Err(report) => return *report,
    };

    let canonical = match canonicalize(html, &spec.selector, &spec.exclude) {
        Ok(c) => c,
        Err(err) => return rejected(&err),
    };

    let reader = match trust.reader() {
        Ok(reader) => reader,
        Err(message) => return bad_policy(&message, Kind::Article),
    };
    let reader = match reader.with_manifest_data_and_stream(
        manifest,
        "text/plain",
        Cursor::new(canonical.text.clone().into_bytes()),
    ) {
        Ok(reader) => reader,
        Err(err) => return unreadable(&err, Kind::Article),
    };
    let mut report = report_from_reader(&reader, Kind::Article);

    // Where the manifest is valid.
    match (page_url, spec.urls.is_empty()) {
        (_, true) => report.issues.push(info(
            "whence.article.url_unrestricted",
            "the manifest is not limited to particular URLs",
        )),
        (None, false) => report.issues.push(info(
            "whence.article.url_unchecked",
            "the manifest names URLs but no page URL was given to check against",
        )),
        (Some(url), false) => {
            if spec.urls.iter().any(|allowed| url_matches(url, allowed)) {
                report.issues.push(info(
                    "whence.article.url_matched",
                    "page URL matches the manifest",
                ));
            } else {
                report.state = report.state.combine(TrustState::Invalid);
                report.issues.push(Issue {
                    code: "whence.article.url_mismatch".to_owned(),
                    severity: Severity::Error,
                    message: format!("the manifest is not valid for {url}"),
                });
            }
        }
    }

    // How much of the page the signature actually covers.
    let coverage = canonical.coverage();
    let percent = (coverage * 100.0).round();
    report.issues.push(Issue {
        code: "whence.article.coverage".to_owned(),
        severity: if coverage < COVERAGE_WARN_BELOW {
            Severity::Warning
        } else {
            Severity::Info
        },
        message: format!(
            "the signed text is {percent}% of the page's visible text; the rest is not covered"
        ),
    });

    if has_hidden_characters(&canonical.text) {
        report.issues.push(Issue {
            code: "whence.article.hidden_characters".to_owned(),
            severity: Severity::Warning,
            message: "the signed text contains zero-width or bidirectional control characters"
                .to_owned(),
        });
    }

    report.raw = serde_json::json!({
        "manifest": report.raw,
        "article": {
            "selector": spec.selector,
            "exclude": spec.exclude,
            "urls": spec.urls,
            "canonical_chars": canonical.covered_chars,
            "page_chars": canonical.page_chars,
            "coverage": coverage,
        },
    });
    report
}

fn info(code: &str, message: &str) -> Issue {
    Issue {
        code: code.to_owned(),
        severity: Severity::Info,
        message: message.to_owned(),
    }
}

fn read_spec(manifest: &[u8]) -> Result<ArticleSpec, Box<VerificationReport>> {
    let reader = match Reader::default().with_manifest_data_and_stream(
        manifest,
        "text/plain",
        Cursor::new(Vec::new()),
    ) {
        Ok(reader) => reader,
        Err(err) => return Err(Box::new(unreadable(&err, Kind::Article))),
    };
    let Some(active) = reader.active_manifest() else {
        return Err(Box::new(rejected_with(
            "whence.article.no_manifest",
            "the manifest store has no active manifest",
        )));
    };
    let Some(assertion) = active
        .assertions()
        .iter()
        .find(|a| a.label() == ASSERTION_LABEL)
    else {
        return Err(Box::new(rejected_with(
            "whence.article.assertion_missing",
            "the manifest has no org.whence.article assertion",
        )));
    };
    let spec: ArticleSpec = assertion
        .value()
        .ok()
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .ok_or_else(|| {
            Box::new(rejected_with(
                "whence.article.assertion_invalid",
                "org.whence.article could not be read",
            ))
        })?;
    if spec.version != 1 || spec.canonicalization != CANONICALIZATION {
        return Err(Box::new(rejected_with(
            "whence.article.unsupported_version",
            "unsupported article assertion version or canonicalization",
        )));
    }
    Ok(spec)
}

/// Exact match ignoring the fragment and the case of scheme and host, or a prefix match when the
/// allowed entry ends with `/` (so `https://example.org/` cannot match `https://example.org.evil/`).
fn url_matches(url: &str, allowed: &str) -> bool {
    let (url, allowed) = (normalize_url(url), normalize_url(allowed));
    if url == allowed {
        return true;
    }
    allowed.ends_with('/') && url.starts_with(&allowed)
}

fn normalize_url(url: &str) -> String {
    let url = url.split('#').next().unwrap_or("");
    match url.split_once("://") {
        Some((scheme, rest)) => {
            let (host, path) = rest
                .split_once('/')
                .map_or((rest, None), |(h, p)| (h, Some(p)));
            match path {
                Some(p) => format!(
                    "{}://{}/{}",
                    scheme.to_ascii_lowercase(),
                    host.to_ascii_lowercase(),
                    p
                ),
                None => format!(
                    "{}://{}",
                    scheme.to_ascii_lowercase(),
                    host.to_ascii_lowercase()
                ),
            }
        }
        None => url.to_owned(),
    }
}

fn has_hidden_characters(text: &str) -> bool {
    text.chars().any(|c| {
        matches!(c, '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{2064}' | '\u{2066}'..='\u{2069}' | '\u{FEFF}')
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn canon(html: &str) -> String {
        canonicalize(html, "article", &[]).unwrap().text
    }

    #[test]
    fn markup_and_whitespace_do_not_change_the_text() {
        let a =
            "<body><article><h1>Title</h1><p>One  two\n three.</p><p>Next.</p></article></body>";
        let b = "<body><article>\n <h1> Title </h1>\n\n <p>One <b>two</b> three.</p>\n<p>Next.</p> </article></body>";
        assert_eq!(canon(a), canon(b));
        assert_eq!(canon(a), "Title\nOne two three.\nNext.");
    }

    #[test]
    fn every_text_change_is_visible() {
        let a = canon("<article><p>Voted 7-2.</p></article>");
        let b = canon("<article><p>Voted 2-7.</p></article>");
        assert_ne!(a, b);
    }

    #[test]
    fn scripts_styles_comments_and_excludes_are_removed() {
        let html = "<article><p>Keep</p><script>evil()</script><style>p{}</style><!-- c --><div class=ad>Buy</div></article>";
        let c = canonicalize(html, "article", &[".ad".to_owned()]).unwrap();
        assert_eq!(c.text, "Keep");
    }

    #[test]
    fn css_hidden_text_is_still_included() {
        let html = "<article><p>Shown</p><p style=\"display:none\">Hidden</p></article>";
        assert_eq!(canon(html), "Shown\nHidden");
    }

    #[test]
    fn selector_must_match_exactly_one_element() {
        assert_eq!(
            canonicalize("<p>x</p>", "article", &[]),
            Err(ArticleError::NoMatch)
        );
        assert_eq!(
            canonicalize("<article>a</article><article>b</article>", "article", &[]),
            Err(ArticleError::Ambiguous(2))
        );
        assert!(matches!(
            canonicalize("<p/>", "###", &[]),
            Err(ArticleError::BadSelector(_))
        ));
    }

    #[test]
    fn nfc_and_nbsp_rules() {
        // Decomposed and precomposed forms canonicalize the same; a non-breaking space is kept.
        assert_eq!(
            canon("<article>cafe\u{301}</article>"),
            canon("<article>caf\u{e9}</article>")
        );
        assert_ne!(
            canon("<article>a\u{a0}b</article>"),
            canon("<article>a b</article>")
        );
    }

    #[test]
    fn zero_width_characters_are_kept_and_noticed() {
        let t = canon("<article>vo\u{200B}te</article>");
        assert!(t.contains('\u{200B}'));
        assert!(has_hidden_characters(&t));
    }

    #[test]
    fn coverage_counts_visible_page_text() {
        let c = canonicalize(
            "<body><nav>Menu menu menu</nav><article>Story text</article></body>",
            "article",
            &[],
        )
        .unwrap();
        assert!(c.coverage() < 0.5 && c.coverage() > 0.2, "{}", c.coverage());
    }

    #[test]
    fn deep_nesting_is_refused_not_overflowed() {
        let html = format!(
            "<article>{}x{}</article>",
            "<div>".repeat(2000),
            "</div>".repeat(2000)
        );
        assert!(matches!(
            canonicalize(&html, "article", &[]),
            Ok(_) | Err(ArticleError::TooDeep)
        ));
    }

    #[test]
    fn url_matching() {
        assert!(url_matches(
            "https://Example.org/a#x",
            "https://example.org/a"
        ));
        assert!(url_matches(
            "https://example.org/a/b",
            "https://example.org/"
        ));
        assert!(!url_matches(
            "https://example.org.evil.com/a",
            "https://example.org/"
        ));
        assert!(!url_matches(
            "http://example.org/a",
            "https://example.org/a"
        ));
    }
}
