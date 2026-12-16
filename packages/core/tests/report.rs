use whence_core::{Kind, SCHEMA_VERSION, TrustState, VerificationReport};

const ALL: [TrustState; 5] = [
    TrustState::VerifiedTrusted,
    TrustState::VerifiedUntrusted,
    TrustState::Unsigned,
    TrustState::Invalid,
    TrustState::Tampered,
];

#[test]
fn combine_never_improves_either_side() {
    for a in ALL {
        for b in ALL {
            let c = a.combine(b);
            assert!(c == a || c == b, "{a:?} + {b:?} produced {c:?}");
            assert_eq!(c, b.combine(a), "combine must be commutative");
            // The result is at least as bad as both inputs.
            assert_eq!(c.combine(a), c);
            assert_eq!(c.combine(b), c);
        }
    }
}

#[test]
fn only_trusted_with_trusted_stays_trusted() {
    for a in ALL {
        for b in ALL {
            let both = a == TrustState::VerifiedTrusted && b == TrustState::VerifiedTrusted;
            assert_eq!(a.combine(b).is_trusted(), both);
        }
    }
}

#[test]
fn tampered_dominates() {
    for a in ALL {
        assert_eq!(a.combine(TrustState::Tampered), TrustState::Tampered);
    }
}

#[test]
fn state_names_are_stable() {
    let names: Vec<String> = ALL
        .iter()
        .map(|s| serde_json::to_string(s).unwrap())
        .collect();
    assert_eq!(
        names,
        [
            "\"verified-trusted\"",
            "\"verified-untrusted\"",
            "\"unsigned\"",
            "\"invalid\"",
            "\"tampered\""
        ]
    );
}

#[test]
fn report_round_trips() {
    let r = VerificationReport::unsigned(Kind::Media);
    assert_eq!(r.schema_version, SCHEMA_VERSION);
    assert_eq!(r.state, TrustState::Unsigned);
    let json = serde_json::to_string(&r).unwrap();
    let back: VerificationReport = serde_json::from_str(&json).unwrap();
    assert_eq!(back, r);
}
