#!/usr/bin/env bash
# Takes PreV away again: the server, the window, the command, the skill and the shortcut. What has been shown stays.
set -euo pipefail
HAR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"
LANK="$HOME/.local/bin/prev"
"$HAR/prev" --stoppa >/dev/null 2>&1 || true # another program may hold the port: the rest goes all the same
[ "${PREV_UTAN_GENVAG:-}" = 1 ] || "$HAR/prev" --ta-bort-genvag
if [ -L "$LANK" ] && [ "$(readlink "$LANK")" = "$HAR/prev" ]; then rm "$LANK"; fi
for hem in "$HOME/.claude" "$HOME/.codex"; do
  s="$hem/skills/prev/SKILL.md"
  if [ -e "$s" ] && grep -q 'Show it in PreV' "$s"; then rm "$s"; fi
  rmdir "$hem/skills/prev" 2>/dev/null || true
done
DATA="${PREV_DATA:-$HOME/.local/share/prev}"
[ ! -d "$DATA" ] || echo "Det som har visats ligger kvar i $DATA. Släng mappen om du inte vill ha det."
