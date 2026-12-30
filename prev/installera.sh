#!/usr/bin/env bash
# Lays PreV out on this computer: the command `prev`, the skill for Claude and Codex, and the desktop shortcut.
# Can be run again (an update does). PREV_UTAN_GENVAG=1 leaves the desktop alone.
set -euo pipefail
HAR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"
LANK="$HOME/.local/bin/prev"
fel() { echo "$*"; exit 1; }

command -v node >/dev/null || fel "PreV behöver Node, som följer med mallen. Kör mallens installation först."
if [ -e "$LANK" ] || [ -L "$LANK" ]; then
  # Another program with the same name is not ours to replace.
  [ "$(readlink "$LANK" || true)" = "$HAR/prev" ] || fel "Det finns redan ett annat program som heter prev ($LANK). PreV lades inte in."
fi
for hem in "$HOME/.claude" "$HOME/.codex"; do
  s="$hem/skills/prev/SKILL.md"
  [ ! -e "$s" ] || grep -q 'Show it in PreV' "$s" || fel "Det finns redan en annan skill som heter prev ($s). PreV lades inte in."
done
chmod +x "$HAR/prev"
mkdir -p "$HOME/.local/bin"
ln -sfn "$HAR/prev" "$LANK"

for hem in "$HOME/.claude" "$HOME/.codex"; do
  [ "$hem" = "$HOME/.codex" ] && [ ! -d "$hem" ] && continue
  mkdir -p "$hem/skills/prev"
  cp "$HAR/skill/SKILL.md" "$hem/skills/prev/SKILL.md"
done

# A server from the version before is replaced now, so that an open window gets the new page.
if "$LANK" --stoppa 2>/dev/null | grep -q stoppad; then "$LANK" --lista >/dev/null || true; fi

if [ "${PREV_UTAN_GENVAG:-}" != 1 ]; then
  "$LANK" --genvag || echo "PreV fungerar ändå: fönstret öppnas när en chatt visar något."
fi
echo "PreV är inlagt. Be en chatt visa dig något, till exempel: rita en enkel bild av en katt och visa mig."
echo "Chattar som redan är öppna känner till PreV först när de startas om."
