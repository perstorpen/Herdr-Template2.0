#!/usr/bin/env bash
# Opens the template in herdr, on a folder of your choice:
#
#   herdr-template [folder] [session name]
#
# The folder is where the chats work (the current folder when none is given). herdr opens in a session of its own,
# named after the folder unless a name is given, with one space and these tabs, in this order:
#   Main Building · Interface · Questions · Side Quests · To Do List · Kontroll · Codex
# The four chats start Claude Code in the folder; To Do List and Kontroll are the lists' own windows, and Codex has a small
# window over the user's own Codex window (codex/codex-agent). Run it again to open the
# session again: missing tabs are made, and what isn't running is started. Nothing is written in the folder.
#   herdr-template --space <folder>   from inside herdr: the folder in a new space of this session, with the same tabs
#                                     (what the command "nytt projekt" in a chat does)
set -uo pipefail

repo="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
. "$repo/lib/background.sh"
bin="$HOME/.local/bin"
export PATH="$bin:$PATH"
node="$(command -v node)"
herdr="$(command -v herdr)"

case "${1:-}" in -h|--help) sed -n 2,12p "$0" | sed 's/^# \{0,1\}//'; exit 0 ;; esac
space_mode=0
if [ "${1:-}" = --space ]; then space_mode=1; shift; fi
[ -n "$node" ] || { echo "Node saknas. Kör install.sh först." >&2; exit 1; }
[ -n "$herdr" ] || { echo "herdr saknas. Kör install.sh först." >&2; exit 1; }

folder="${1:-$PWD}"
case "$folder" in /*) ;; ~*) folder="${folder/#\~/$HOME}" ;; *) folder="$PWD/$folder" ;; esac
name="${2:-$(basename "$folder")}"
session=$(tr -c 'a-zA-Z0-9_-' '-' <<<"$name" | sed 's/-*$//')
[ -n "$session" ] || session=template

CHATS=("Main Building" "Interface" "Questions" "Side Quests")
# The windows that are not chats, and the program each runs.
declare -A WINDOWS=(["To Do List"]="$repo/todo/todo.js" [Kontroll]="$repo/kontroll/kontroll.js" [Codex]="$repo/codex/codex-agent")
ORDER=("${CHATS[@]}" "To Do List" Kontroll Codex)

h() { "$herdr" --session "$session" "$@" 2>/dev/null; }
field() { "$node" -e "$1" "${@:2}" 2>/dev/null; }
tabsJson() { h tab list; }
panesJson() { h pane list; }

# Tab id for a label, or empty.
tabOf() { tabsJson | field "const t=JSON.parse(require('fs').readFileSync(0,'utf8')).result?.tabs??[];process.stdout.write(t.find(x=>x.label===process.argv[1])?.tab_id??'')" "$1"; }
# The pane in a tab: "<pane id> <agent or -> <terminal title>".
paneOf() { panesJson | field "const p=(JSON.parse(require('fs').readFileSync(0,'utf8')).result?.panes??[]).find(x=>x.tab_id===process.argv[1]);if(p)process.stdout.write([p.pane_id,p.agent||'-',p.terminal_title||''].join(' '))" "$1"; }

build() {
  local i
  for i in $(seq 1 60); do panesJson | grep -q '"panes"' && break; sleep 0.5; done
  local first ws count
  first=$(tabsJson | field "const t=JSON.parse(require('fs').readFileSync(0,'utf8')).result?.tabs??[];if(t.length)process.stdout.write(t[0].tab_id+' '+t[0].workspace_id+' '+t.length)")
  [ -n "$first" ] || return
  read -r first ws count <<<"$first"
  # A new session has one bare tab: it becomes the first chat.
  if [ "$count" = 1 ] && [ -z "$(tabOf "${CHATS[0]}")" ]; then h tab rename "$first" "${CHATS[0]}" >/dev/null; fi
  local label
  for label in "${ORDER[@]}"; do
    [ -n "$(tabOf "$label")" ] || h tab create --workspace "$ws" --cwd "$folder" --label "$label" --no-focus >/dev/null
  done
  # Put the tabs in order: a pane moved to a new tab goes last, and a chat keeps running.
  local labels want pane
  labels=$(tabsJson | field "const t=JSON.parse(require('fs').readFileSync(0,'utf8')).result?.tabs??[];process.stdout.write(t.map(x=>x.label).filter(l=>process.argv.slice(1).includes(l)).join('|'))" "${ORDER[@]}")
  want=$(IFS='|'; echo "${ORDER[*]}")
  if [ "$labels" != "$want" ]; then
    for label in "${ORDER[@]}"; do
      read -r pane _ _ <<<"$(paneOf "$(tabOf "$label")")"
      [ -n "${pane:-}" ] && h pane move "$pane" --new-tab --label "$label" --no-focus >/dev/null
    done
  fi
  sleep 3   # herdr resumes the chats it had by itself; give it the time to.
  local tab agent title
  for label in "${ORDER[@]}"; do
    tab=$(tabOf "$label"); [ -n "$tab" ] || continue
    read -r pane agent title <<<"$(paneOf "$tab")"
    [ -n "${pane:-}" ] || continue
    if [ -n "${WINDOWS[$label]:-}" ]; then
      # A running window's title begins with its label ("To Do List · mapp").
      [ "$agent" = - ] && [[ "$title" != "$label"* ]] && h pane run "$pane" "cd '$folder' && exec '$node' '${WINDOWS[$label]}' ui" >/dev/null
    elif [ "$agent" = - ]; then
      h pane run "$pane" "cd '$folder' && claude" >/dev/null
    fi
  done
  HERDR_SOCKET_PATH="$HOME/.config/herdr/sessions/$session/herdr.sock" "$node" "$repo/todo/todo.js" renew 2>/dev/null
  h tab focus "$(tabOf "${CHATS[0]}")" >/dev/null
}

# A project in a space of its own, in the herdr this is run from (the command "nytt projekt", hooks/project.js): the space
# is named after the folder and gets the same tabs in the same order. A space for the folder that is open already is shown.
space() {
  [ -n "${HERDR_SOCKET_PATH:-}" ] || { echo "Det här körs inifrån herdr." >&2; exit 1; }
  local label ws first tab pane i
  label="$(basename "$folder")"
  hs() { "$herdr" "$@" 2>/dev/null; }
  ws=$(hs workspace list | field "const w=JSON.parse(require('fs').readFileSync(0,'utf8')).result?.workspaces??[];process.stdout.write(w.find(x=>x.label===process.argv[1])?.workspace_id??'')" "$label")
  if [ -n "$ws" ]; then hs workspace focus "$ws" >/dev/null; return; fi
  # The answer's shape is herdr's: the first workspace_id in it, wherever it is.
  ws=$(hs workspace create --cwd "$folder" --label "$label" --focus | field "const f=o=>o&&typeof o==='object'?(o.workspace_id??Object.values(o).map(f).find(Boolean)):undefined;process.stdout.write(f(JSON.parse(require('fs').readFileSync(0,'utf8')))??'')")
  [ -n "$ws" ] || { echo "herdr kunde inte skapa en space." >&2; exit 1; }
  tabsIn() { hs tab list | field "const t=(JSON.parse(require('fs').readFileSync(0,'utf8')).result?.tabs??[]).filter(x=>x.workspace_id===process.argv[1]);process.stdout.write(t.map(x=>x.tab_id+'\t'+x.label).join('\n'))" "$ws"; }
  first=$(tabsIn | head -1 | cut -f1)
  [ -n "$first" ] && hs tab rename "$first" "${CHATS[0]}" >/dev/null
  for label in "${ORDER[@]:1}"; do hs tab create --workspace "$ws" --cwd "$folder" --label "$label" --no-focus >/dev/null; done
  for i in $(seq 1 20); do [ "$(tabsIn | wc -l)" -ge "${#ORDER[@]}" ] && break; sleep 0.3; done
  while IFS=$'\t' read -r tab label; do
    [ -n "$tab" ] || continue
    pane=$(hs pane list | field "const p=(JSON.parse(require('fs').readFileSync(0,'utf8')).result?.panes??[]).find(x=>x.tab_id===process.argv[1]);process.stdout.write(p?.pane_id??'')" "$tab")
    [ -n "$pane" ] || continue
    if [ -n "${WINDOWS[$label]:-}" ]; then hs pane run "$pane" "cd '$folder' && exec '$node' '${WINDOWS[$label]}' ui" >/dev/null
    else hs pane run "$pane" "cd '$folder' && claude" >/dev/null; fi
  done < <(tabsIn)
  [ -n "$first" ] && hs tab focus "$first" >/dev/null
}

mkdir -p "$folder"
cd "$folder" || exit 1
if [ "$space_mode" = 1 ]; then
  space
  exit 0
fi
"$node" "$repo/todo/todo.js" --project "$folder" claim
if [ -n "${HERDR_ENV:-}" ] && [ "${HERDR_SOCKET_PATH:-}" = "$HOME/.config/herdr/sessions/$session/herdr.sock" ]; then
  build   # run from inside this very session: only fix the tabs
  start_background "$session"
  exit 0
fi
build &
unset HERDR_ENV HERDR_PANE_ID HERDR_TAB_ID HERDR_WORKSPACE_ID HERDR_SOCKET_PATH
start_background "$session"
"$herdr" --session "$session"
status=$?
printf '\033]111\033\\'   # the terminal's own background again, if a project with a colour was in view (theme/theme.js)
exit $status
