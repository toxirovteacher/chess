#!/bin/sh
# Bundle js/ into dist/ (one small file per page) so phones download a few files instead of dozens.
# Run after every change to js/:  sh tools/bundle.sh
set -e
cd "$(dirname "$0")/.."
rm -rf dist
npx --yes esbuild@0.24.0 js/app.js --bundle --format=esm --minify --target=es2020 \
  --outdir=dist --entry-names=[name] --log-level=warning
npx --yes esbuild@0.24.0 css/index.css --bundle --minify --outfile=dist/app.css --external:*.woff2 --log-level=warning
