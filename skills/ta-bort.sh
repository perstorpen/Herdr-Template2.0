#!/usr/bin/env bash
# Takes the list away again, with the skills that were fetched from it. The person's own skills and those of the template stay.
set -euo pipefail
HAR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"
LANK="$HOME/.local/bin/herdr-skills"
node "$HAR/herdr-skills" avinstallera
if [ -L "$LANK" ] && [ "$(readlink "$LANK")" = "$HAR/herdr-skills" ]; then rm "$LANK"; fi
