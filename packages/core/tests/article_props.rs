use proptest::prelude::*;
use whence_core::article::canonicalize;

fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

proptest! {
    /// Arbitrary markup, however broken, never panics.
    #[test]
    fn arbitrary_html_never_panics(s in ".{0,400}") {
        let _ = canonicalize(&format!("<article>{s}</article>"), "article", &[]);
        let _ = canonicalize(&s, "article", &[]);
    }

    /// Canonical text is a fixed point: re-rendering it as paragraphs canonicalizes to itself.
    #[test]
    fn canonical_text_is_idempotent(s in "[ a-zA-Z0-9<>&é\n\t]{0,200}") {
        if let Ok(c) = canonicalize(&format!("<article>{}</article>", escape(&s)), "article", &[]) {
            let rebuilt = format!(
                "<article>{}</article>",
                c.text.lines().map(|l| format!("<p>{}</p>", escape(l))).collect::<String>()
            );
            let again = canonicalize(&rebuilt, "article", &[]).unwrap();
            prop_assert_eq!(again.text, c.text);
        }
    }

    /// Spacing and line breaks between words never change the text.
    #[test]
    fn whitespace_between_words_is_irrelevant(words in prop::collection::vec("[a-z]{1,8}", 1..12), gaps in prop::collection::vec("[ \t\n]{1,4}", 12)) {
        let tight = words.join(" ");
        let loose: String = words.iter().zip(gaps.iter().cycle()).map(|(w, g)| format!("{w}{g}")).collect();
        let a = canonicalize(&format!("<article><p>{tight}</p></article>"), "article", &[]).unwrap();
        let b = canonicalize(&format!("<article><p>{loose}</p></article>"), "article", &[]).unwrap();
        prop_assert_eq!(a.text, b.text);
    }

    /// Changing one word always changes the text.
    #[test]
    fn a_changed_word_is_always_visible(words in prop::collection::vec("[a-z]{2,8}", 2..10), i in 0usize..10) {
        let i = i % words.len();
        let mut changed = words.clone();
        changed[i].push('x');
        let a = canonicalize(&format!("<article><p>{}</p></article>", words.join(" ")), "article", &[]).unwrap();
        let b = canonicalize(&format!("<article><p>{}</p></article>", changed.join(" ")), "article", &[]).unwrap();
        prop_assert_ne!(a.text, b.text);
    }
}
