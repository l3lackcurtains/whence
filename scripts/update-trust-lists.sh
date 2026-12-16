#!/usr/bin/env bash
# Refreshes the bundled C2PA trust lists from the official repository and records the upstream
# commit and file hashes in packages/core/trust/SOURCE.json. Needs `gh` and `jq`.
# A test in whence-core fails if the files and SOURCE.json disagree.
set -euo pipefail
cd "$(dirname "$0")/../packages/core/trust"
repo=c2pa-org/conformance-public
commit=$(gh api "repos/$repo/commits?path=trust-list&per_page=1" --jq '.[0].sha')
committed=$(gh api "repos/$repo/commits?path=trust-list&per_page=1" --jq '.[0].commit.committer.date')
files='{}'
for f in C2PA-TRUST-LIST C2PA-TSA-TRUST-LIST; do
  # Fetch at the recorded commit so the files and the metadata cannot drift apart.
  gh api -H "Accept: application/vnd.github.raw" "repos/$repo/contents/trust-list/$f.pem?ref=$commit" > "$f.pem"
  grep -q "BEGIN CERTIFICATE" "$f.pem" || { echo "$f.pem has no certificates" >&2; exit 1; }
  files=$(jq --arg k "$f.pem" --arg v "$(sha256sum "$f.pem" | cut -d' ' -f1)" '. + {($k): $v}' <<<"$files")
done
jq -n --arg c "$commit" --arg d "$committed" --argjson f "$files" \
  '{source: "https://github.com/c2pa-org/conformance-public/tree/main/trust-list", commit: $c, committed: $d, files: $f}' > SOURCE.json
echo "trust lists at $commit ($committed)"
