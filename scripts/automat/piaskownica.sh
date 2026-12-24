#!/usr/bin/env bash
# Sprawdza kod napisany przez model w zamkniętym kontenerze: bez internetu, bez sekretów, bez katalogu .git.
# Użycie: piaskownica.sh KATALOG_REPO KATALOG_ROBOCZY
set -euo pipefail
repo=$1; box=$2
mkdir -p "$box"
[ -d "$box/node_modules" ] || cp -a "$repo/node_modules" "$box/node_modules"
rsync -a --delete --exclude .git --exclude node_modules --exclude dist --exclude android "$repo/" "$box/"
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --memory 5g --pids-limit 512 \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI=1 -v "$box:/w" -w /w "${OBRAZ_NODE:-node:20}" \
  timeout 600 sh -c 'npx --no-install vite-node scripts/app/mapa.ts && npx --no-install tsc --pretty false && npx --no-install vitest run --reporter=dot && npx --no-install vite build --logLevel error' 2>&1
