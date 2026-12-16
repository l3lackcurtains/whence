//! Signing of article manifests. Verification never uses this module.

use std::io::Cursor;

use c2pa::{Builder, Context};
use serde_json::json;

use crate::article::{ASSERTION_LABEL, ArticleError, ArticleSpec, canonicalize};

#[derive(Debug, thiserror::Error)]
pub enum SignError {
    #[error(transparent)]
    Article(#[from] ArticleError),
    #[error("signing failed: {0}")]
    C2pa(#[from] c2pa::Error),
    #[error("could not encode the article assertion: {0}")]
    Json(#[from] serde_json::Error),
}

/// Signs the canonical text of the element of `html` named by `spec`, returning a detached C2PA
/// manifest (the contents of a `.c2pa` file).
///
/// `alg` is a C2PA signing algorithm name such as `es256`; `cert_pem` is the certificate chain
/// and `key_pem` the private key, both PEM.
pub fn sign_article(
    html: &str,
    spec: &ArticleSpec,
    title: &str,
    cert_pem: &str,
    key_pem: &str,
    alg: &str,
) -> Result<Vec<u8>, SignError> {
    // Signing a selection that verification would reject helps nobody.
    let canonical = canonicalize(html, &spec.selector, &spec.exclude)?;

    let context = Context::new().with_settings(json!({
        "signer": { "local": { "alg": alg, "sign_cert": cert_pem, "private_key": key_pem } },
        "builder": {
            "claim_generator_info": { "name": "whence" },
            "intent": { "create": "digitalCreation" },
        },
    }))?;
    let mut builder = Builder::from_context(context).with_definition(json!({ "title": title }))?;
    builder.set_no_embed(true);
    builder.add_assertion_json(ASSERTION_LABEL, spec)?;

    let mut source = Cursor::new(canonical.text.into_bytes());
    let mut dest = Cursor::new(Vec::new());
    Ok(builder.save_to_stream("text/plain", &mut source, &mut dest)?)
}
