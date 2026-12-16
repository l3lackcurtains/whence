#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    // Only valid UTF-8 is meaningful as HTML; skip bytes that aren't.
    let Ok(html) = std::str::from_utf8(data) else {
        return;
    };
    // Use a stable selector that may or may not match — both paths must not panic.
    let _ = whence_core::canonicalize(html, "article", &[]);
});
