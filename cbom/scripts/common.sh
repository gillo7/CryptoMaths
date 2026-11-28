# shared by the step scripts: paths, output dir, merge
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$ROOT/tools"
# out/<name>/<date>/ : running all three steps for the same name on the same day builds one CBOM
setup_out() { OUT=${OUT:-$ROOT/out/$1/$(date +%Y%m%d)}; RAW="$OUT/raw"; mkdir -p "$RAW"; }
merge() { python3 -I "$ROOT/scripts/merge_cbom.py" --target "$NAME" --out "$OUT/cbom.json" "$RAW"; }
