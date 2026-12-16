#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    // Feed arbitrary bytes as image/jpeg; must not panic.
    let _ = whence_core::verify(data, "image/jpeg");
});
