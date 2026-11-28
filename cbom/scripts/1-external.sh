#!/usr/bin/env bash
# STEP 1 - external view: what a client negotiates. Run from outside, against hosts you may test.
# Usage: scripts/1-external.sh -t host [-T tls_ports] [-s ssh_ports] [-n name] [-o outdir]
#   -T  TLS ports, comma separated; port:proto for STARTTLS (25:smtp, 5432:postgres)  default 443
#   -s  SSH ports, comma separated                                                   default none
#   -n  name of the output folder (default: target) - use the same name as steps 2/3 to merge
set -uo pipefail
source "$(dirname "$0")/common.sh"
TARGET=""; TLS_PORTS=443; SSH_PORTS=""; NAME=""; OUT=""
while getopts "t:T:s:n:o:h" o; do case $o in
  t) TARGET=$OPTARG;; T) TLS_PORTS=$OPTARG;; s) SSH_PORTS=$OPTARG;; n) NAME=$OPTARG;; o) OUT=$OPTARG;;
  *) sed -n '2,7p' "$0"; exit 1;; esac; done
[ -n "$TARGET" ] || { sed -n '2,7p' "$0"; exit 1; }
NAME=${NAME:-$TARGET}; setup_out "$NAME"

IFS=, read -ra TP <<< "$TLS_PORTS"
for e in "${TP[@]}"; do
  port=${e%%:*}; proto=""; [[ $e == *:* ]] && proto=${e#*:}
  echo "[*] tls $TARGET:$port ${proto:+(starttls $proto)}"
  rm -f "$RAW/tls-$port.json"
  "$T/testssl.sh/testssl.sh" --quiet --warnings off --color 0 -p -E -f -S ${proto:+--starttls $proto} \
    --jsonfile "$RAW/tls-$port.json" "$TARGET:$port" > "$RAW/tls-$port.log" 2>&1 || true
done
IFS=, read -ra SP <<< "$SSH_PORTS"
for p in "${SP[@]}"; do
  echo "[*] ssh $TARGET:$p"
  "$T/venv/bin/ssh-audit" -j -p "$p" "$TARGET" > "$RAW/ssh-$p.json" 2>/dev/null || true   # non-zero = warnings
done
merge
