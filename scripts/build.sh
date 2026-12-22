#!/usr/bin/env bash
# Build the site into _site/. Used by both GitHub Actions and local preview,
# so what you preview is exactly what gets deployed.
# Today there is no build step: it copies site/ as-is. Add one here when needed.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site
cp -R site _site
echo "Built _site/"
