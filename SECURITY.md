# Security policy

whence has **not been audited**. Read [docs/security.md](docs/security.md) for the threat model
and known limits before relying on it.

## Reporting a vulnerability

Do not open a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/l3lackcurtains/whence/security/advisories/new)
on this repository. Include what you found, how to reproduce it, and the affected version.

You can expect an acknowledgement within a week. Fixes ship in a patch release and the advisory
credits you unless you prefer otherwise.

## Supported versions

Only the latest release receives security fixes while the project is below 1.0.

## Scope

In scope: manifest and signature parsing, trust-list handling, trust-state decisions (anything
that shows a result as more trusted than it is), the CLI, the browser app and the extension.
Out of scope: content whose signer lied at capture time, and manifests stripped before the
content reached whence.
