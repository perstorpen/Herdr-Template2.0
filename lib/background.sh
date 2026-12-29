# The two programs each herdr session has in the background: the agent boxes (agentbox/box.js) and the projects' colours
# (theme/theme.js). Both end by themselves when their session has been gone for ten minutes. Sourced by start.sh and
# install.sh, which set $repo.

# The template's folder as a pattern for pgrep and pkill, every sign in it meant as it stands.
repo_pattern() { printf '%s' "$repo" | sed 's/[][\\.*^$+?(){}|]/\\&/g'; }

# Starts both for a session, anew if they run already, so a new version of the template is what runs.
start_background() {
  local session="$1" node program
  node="$(command -v node)" || return 0
  for program in agentbox/box.js theme/theme.js; do
    pkill -f "$(repo_pattern)/$program run --session $session\$" 2>/dev/null || true
    setsid nohup "$node" "$repo/$program" run --session "$session" >/dev/null 2>&1 </dev/null &
  done
}

# The same for every session that has them now (after an update).
restart_background() {
  local session
  for session in $(pgrep -af "$(repo_pattern)/agentbox/box.js run --session " | sed -n 's/.* run --session \([A-Za-z0-9_-]*\)$/\1/p' | sort -u); do
    start_background "$session"
  done
}
