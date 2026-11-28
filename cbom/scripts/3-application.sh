#!/usr/bin/env bash
# STEP 3 - application layer:
#   a) dependency inventory of THIS host: crypto libs + versions, which service loads which lib,
#      PQC capability per version (deps_inventory.py; run as root to see every process)
#   b) source-code scan of app repos (sonar-cryptography via the cbomkit-action image; Java/Python/Go)
# Usage: sudo scripts/3-application.sh [-r repo_path_or_git_url]... [-D] [-n name] [-o outdir]
#   -r  repo to scan (repeatable). Java repos give better results when built first (mvn package)
#   -D  skip the dependency inventory (e.g. when only scanning code on a dev machine)
set -uo pipefail
source "$(dirname "$0")/common.sh"
REPOS=(); DEPS=1; NAME=$(hostname); OUT=""
IMG=ghcr.io/cbomkit/cbomkit-action:edge
while getopts "r:Dn:o:h" o; do case $o in
  r) REPOS+=("$OPTARG");; D) DEPS=0;; n) NAME=$OPTARG;; o) OUT=$OPTARG;; *) sed -n '2,9p' "$0"; exit 1;; esac; done
setup_out "$NAME"

if [ $DEPS = 1 ]; then
  echo "[*] dependency inventory"
  python3 -I "$ROOT/scripts/deps_inventory.py" > "$RAW/deps.cbom.json"
fi

for r in "${REPOS[@]}"; do
  if [[ $r =~ ^(https?|git@|ssh://) ]]; then
    SRC=$(mktemp -d); git clone -q --depth 1 "$r" "$SRC" || { echo "[!] clone failed: $r"; continue; }
    label=$(basename "$r" .git)
  else
    SRC=$(cd "$r" && pwd); label=$(basename "$SRC")
  fi
  echo "[*] source: $label"
  W=$(mktemp -d); touch "$W/gh_output"
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp \
    -e GITHUB_WORKSPACE=/src -e GITHUB_OUTPUT=/out/gh_output -e CBOMKIT_OUTPUT_DIR=/out \
    -e CBOMKIT_GENERATE_MODULE_CBOMS=false -e CBOMKIT_JAVA_REQUIRE_BUILD=false \
    -v "$SRC":/src:ro -v "$W":/out "$IMG" > "$RAW/src-$label.log" 2>&1
  if [ -s "$W/cbom.json" ]; then mv "$W/cbom.json" "$RAW/src-$label.cbom.json"
  else echo "[!] scan failed, see $RAW/src-$label.log"; fi
  rm -rf "$W"; [[ $r =~ ^(https?|git@|ssh://) ]] && rm -rf "$SRC"
done
merge
