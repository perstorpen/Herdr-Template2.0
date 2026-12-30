#!/usr/bin/env bash
# Lays out the command `herdr-skills` and the skill `valj-skills`. Fetches none of the skills: the person chooses. Can be run again.
set -euo pipefail
HAR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"
LANK="$HOME/.local/bin/herdr-skills"
fel() { echo "$*"; exit 1; }

command -v node >/dev/null || fel "Det här behöver Node, som följer med mallen. Kör mallens installation först."
if [ -e "$LANK" ] || [ -L "$LANK" ]; then
  [ "$(readlink "$LANK" || true)" = "$HAR/herdr-skills" ] || fel "Det finns redan ett annat program som heter herdr-skills ($LANK)."
fi
chmod +x "$HAR/herdr-skills"
"$HAR/herdr-skills" installera
mkdir -p "$HOME/.local/bin"
ln -sfn "$HAR/herdr-skills" "$LANK"
"$LANK" lista
