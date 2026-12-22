#!/usr/bin/env bash
# Build, then serve locally under /PaperDiscovery/ to match the GitHub Pages URL.
# Usage: scripts/preview.sh [port]   (default 8000)
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8000}"
scripts/build.sh
ROOT="$(mktemp -d)"
trap 'rm -rf "$ROOT"' EXIT
ln -s "$PWD/_site" "$ROOT/PaperDiscovery"
echo "Preview: http://localhost:$PORT/PaperDiscovery/   (Ctrl+C to stop)"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT"
