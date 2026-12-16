//! Signs content with the c2pa-rs test certificate, for tests and fixture generation only.
#![allow(dead_code)]

use std::io::Cursor;
use std::path::PathBuf;

use c2pa::{Builder, Context};
use serde_json::json;

pub fn cert() -> String {
    certs("es256.pub")
}

pub fn key() -> String {
    certs("es256.pem")
}

fn certs(name: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/certs")
        .join(name);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

/// Embeds a manifest signed by the test certificate (not on any trust list).
pub fn sign(bytes: &[u8], mime: &str) -> Vec<u8> {
    let context = Context::new()
        .with_settings(json!({
            "signer": { "local": {
                "alg": "es256",
                "sign_cert": certs("es256.pub"),
                "private_key": certs("es256.pem"),
            }},
            "builder": {
                "claim_generator_info": { "name": "whence-tests" },
                "intent": { "create": "digitalCreation" },
            },
        }))
        .expect("settings");
    let mut builder = Builder::from_context(context)
        .with_definition(json!({ "title": "whence test fixture" }))
        .expect("definition");
    let mut source = Cursor::new(bytes.to_vec());
    let mut dest = Cursor::new(Vec::new());
    builder
        .save_to_stream(mime, &mut source, &mut dest)
        .expect("signing");
    dest.into_inner()
}
