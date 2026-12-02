#!/bin/sh
# Deploy the game to Cloudflare Workers (snowball.gubbins.app).
# Stages a clean copy of the site into .tmp/dist, then wrangler deploy.

set -e
cd "$(dirname "$0")"

rm -rf .tmp/dist
mkdir -p .tmp/dist

# Only ship what the game needs: the page, styles and modules.
for f in index.html style.css src; do
  cp -R "$f" .tmp/dist/
done

wrangler deploy
