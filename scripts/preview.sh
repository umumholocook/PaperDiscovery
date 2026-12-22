#!/usr/bin/env bash
# Serve locally under /PaperDiscovery/ to match the GitHub Pages URL.
# Usage: scripts/preview.sh [port]   (default 8000)
# build.sh is currently a plain copy, so this serves site/ directly: edits show on reload.
# If build.sh ever transforms files, serve _site/ here instead (and rebuild on change).
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8000}"
ROOT="$(mktemp -d)"
trap 'rm -rf "$ROOT"' EXIT
ln -s "$PWD/site" "$ROOT/PaperDiscovery"
echo "Preview: http://localhost:$PORT/PaperDiscovery/   (Ctrl+C to stop)"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT"
