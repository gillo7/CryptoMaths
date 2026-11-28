#!/usr/bin/env bash
# STEP 2 - internal view: certs, keys, crypto configs on disk (cbomkit-theia). Run ON the host, as root.
# Usage: sudo scripts/2-internal.sh [-f "paths"] [-n name] [-o outdir]
#   -f  paths to scan (default "/etc /usr/lib/ssl /usr/local /opt /srv"); add app data dirs as needed,
#       but not all of /var/lib (container image layers make it crawl)
#   -n  name of the output folder (default: hostname)
# Without root it falls back to running cbomkit-theia as root in a container with read-only mounts.
set -uo pipefail
source "$(dirname "$0")/common.sh"
FS_PATHS="/etc /usr/lib/ssl /usr/local /opt /srv"; NAME=$(hostname); OUT=""
while getopts "f:n:o:h" o; do case $o in
  f) FS_PATHS=$OPTARG;; n) NAME=$OPTARG;; o) OUT=$OPTARG;; *) sed -n '2,7p' "$0"; exit 1;; esac; done
setup_out "$NAME"
[ -x "$T/bin/cbomkit-theia" ] || { echo "tools missing: run scripts/install-tools.sh"; exit 1; }
echo "[*] filesystem: $FS_PATHS"
# cbomkit-theia aborts on any unreadable dir, hence root. --ignore skips noise that is not host crypto.
IGN="--ignore=*/docker/overlay2/*,*/containerd/*,*/snapd/*,*/site-packages/*,*/node_modules/*"
if [ "$(id -u)" = 0 ]; then
  STAGE=$(mktemp -d)
  for p in $FS_PATHS; do [ -e "$p" ] && mkdir -p "$STAGE$p" && mount --bind -o ro "$p" "$STAGE$p"; done
  "$T/bin/cbomkit-theia" dir "$STAGE" $IGN --log-level error > "$RAW/fs.cbom.json" 2> "$RAW/fs.log"
  for p in $FS_PATHS; do umount "$STAGE$p" 2>/dev/null; done; rm -rf "$STAGE"
elif command -v docker >/dev/null; then
  echo "    (not root: using a root container with read-only mounts)"
  MOUNTS=(); for p in $FS_PATHS; do [ -e "$p" ] && MOUNTS+=(-v "$p:/host$p:ro"); done
  docker run --rm -e HOME=/tmp -v "$T/bin/cbomkit-theia:/cbomkit-theia:ro" "${MOUNTS[@]}" \
    debian:stable-slim /cbomkit-theia dir /host $IGN --log-level error > "$RAW/fs.cbom.json" 2> "$RAW/fs.log"
else
  echo "[!] need root (or docker) for the filesystem scan"; exit 1
fi
[ -s "$RAW/fs.cbom.json" ] || { echo "[!] cbomkit-theia failed:"; tail -3 "$RAW/fs.log"; }

# cbomkit-theia drops certs it can't parse (ML-DSA, SLH-DSA...): catch them with OpenSSL >= 3.5
OSSL=""
for o in $(which -a openssl /usr/local/bin/openssl 2>/dev/null | awk '!s[$0]++'); do
  v=$("$o" version 2>/dev/null | awk '{print $2}')
  [ "$(printf '%s\n3.5\n' "$v" | sort -V | head -1)" = 3.5 ] && { OSSL=$o; break; }
done
if [ -n "$OSSL" ]; then
  echo "[*] PQC certificates (parsed with $OSSL)"
  python3 -I "$ROOT/scripts/pq_certs.py" --openssl "$OSSL" $FS_PATHS > "$RAW/pqcerts.cbom.json"
elif grep -q "unknown algorithm" "$RAW/fs.log" 2>/dev/null; then
  echo "[!] some certs use algorithms cbomkit-theia can't parse (likely PQC); install OpenSSL >= 3.5 to include them"
fi
merge
