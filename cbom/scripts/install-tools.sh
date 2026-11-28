#!/usr/bin/env bash
# Install the CBOM tooling locally under ./tools (no sudo needed).
#   scripts/install-tools.sh            everything (cbomkit-theia needs Go or Docker)
#   scripts/install-tools.sh external   only what the external view needs: testssl.sh and ssh-audit
#   - cbomkit-theia : filesystem scan (certs, keys, openssl.cnf, java.security) -> CycloneDX CBOM
#   - testssl.sh    : live TLS scan (protocols, ciphers, groups incl. ML-KEM hybrids, cert)
#   - ssh-audit     : live SSH scan (kex incl. sntrup/mlkem hybrids, host keys, ciphers, MACs)
#   - cbomkit-action: source-code scan (Docker image wrapping sonar-cryptography)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$ROOT/tools"
mkdir -p "$T/bin"

clone() { [ -d "$T/$2/.git" ] && git -C "$T/$2" pull -q --ff-only || git clone -q --depth 1 "$1" "$T/$2"; }

echo "[*] testssl.sh";  clone https://github.com/testssl/testssl.sh testssl.sh
echo "[*] ssh-audit";   [ -d "$T/venv" ] || python3 -m venv "$T/venv"; "$T/venv/bin/pip" install -q -U ssh-audit
[ "${1:-}" = external ] && { echo "[+] done (external view only), tools in $T"; exit 0; }
echo "[*] cbomkit-theia"; clone https://github.com/cbomkit/cbomkit-theia cbomkit-theia
cd "$T/cbomkit-theia"
if command -v go >/dev/null; then
  CGO_ENABLED=0 GOTOOLCHAIN=auto go build -o "$T/bin/cbomkit-theia" .
else
  # no local Go: build inside a throwaway golang container
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e GOTOOLCHAIN=auto -e CGO_ENABLED=0 \
    -v "$PWD":/src -w /src golang:latest go build -o /src/.cbomkit-theia.bin .
  mv .cbomkit-theia.bin "$T/bin/cbomkit-theia"
fi

echo "[*] cbomkit-action image (source-code scanner)"; docker pull -q ghcr.io/cbomkit/cbomkit-action:edge
echo "[+] done, tools in $T"
