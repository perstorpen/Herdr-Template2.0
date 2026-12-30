#!/usr/bin/env bash
# Copies PreV to the template's branch `tillval`, checked out in <folder>, and sets its version from NYTT.md. Commits nothing.
set -euo pipefail
HAR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MAL="${1:?Ange mappen med mallens gren tillval}"
[ "$(git -C "$MAL" branch --show-current)" = tillval ] || { echo "$MAL står inte på grenen tillval"; exit 1; }
VERSION="$(sed -n 's/^## \([0-9.]*\) .*/\1/p' "$HAR/NYTT.md" | head -1)"
mkdir -p "$MAL/prev"
rsync -a --delete --exclude node_modules "$HAR/" "$MAL/prev/"
VERSION="$VERSION" node -e '
  const fs = require("fs"), f = process.argv[1], d = JSON.parse(fs.readFileSync(f)), t = d.tillval.find((x) => x.id === "prev");
  t.version = process.env.VERSION; fs.writeFileSync(f, JSON.stringify(d, null, 2) + "\n");' "$MAL/tillval.json"
echo "PreV $VERSION ligger i $MAL/prev"
