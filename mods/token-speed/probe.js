// The shell scripts the item runs. Each one passes on only times and counts: nothing of a screen or a conversation reaches the
// mod, and nothing is written or sent anywhere.

// Per Claude Code terminal: whether a turn is running, and the bracket at the end of its spinner line, "(12s · ↓ 1.4k tokens)".
// The spinner line starts in the first column with one of Claude Code's marks; anything quoted in a conversation is indented.
export const SCREENS = `
export LC_ALL=C
hc=$(command -v hc || echo "$HOME/.local/bin/hc")
for a in "$@"; do printf '\\001%s\\n' "$a"; "$hc" read "$a" 2>/dev/null; done | awk '
  function tell() { if (a == "") return; if (!n) printf "%s\\tgone\\n", a; else printf "%s\\t%d\\t%d\\t%s\\n", a, (e && n - e < 8), spin, p }
  /^\\001/ { tell(); a = substr($0, 2); n = e = spin = 0; p = ""; next }
  { n++ }
  /^(·|✢|✳|✶|✻|✽|∗|\\*) / && /…([ \\t]+\\(.*\\))?[ \\t]*$/ { spin = 1; p = ""; if (match($0, /\\([^()]*\\)[ \\t]*$/)) p = substr($0, RSTART, RLENGTH) }
  /esc to interrupt/ { e = n }
  END { tell() }'
`;

// Codex, for the folder in $1: the newest session started there, as "in <time>" and "out <time> <output tokens>".
export const CODEX = `
export LC_ALL=C
dir="\${CODEX_HOME:-$HOME/.codex}/sessions"
[ -d "$dir" ] || exit 0
find "$dir" -name 'rollout-*.jsonl' -mtime -2 -exec ls -t {} + 2>/dev/null | head -n 12 | while IFS= read -r f; do
  head -n 1 "$f" | grep -qF "\\"cwd\\":\\"$1\\"" || continue
  tail -n 400 "$f" | awk '
    match($0, /"timestamp":"[^"]*"/) { t = substr($0, RSTART + 13, RLENGTH - 14) }
    /"type":"(task_started|user_message|function_call_output|custom_tool_call_output)"/ { print "in", t; next }
    /"type":"token_usage_record"/ { if (match($0, /"output_tokens":[0-9]+/)) print "out", t, substr($0, RSTART + 16, RLENGTH - 16) }'
  break
done
`;

// OpenCode, for the folder in $1: "tokens|created|completed" of its last finished reply.
export const OPENCODE = `
db="\${XDG_DATA_HOME:-$HOME/.local/share}/opencode/opencode.db"
[ -f "$db" ] && command -v sqlite3 >/dev/null || exit 0
dir=$(printf '%s' "$1" | sed "s/'/''/g")
sqlite3 -readonly "$db" "select coalesce(json_extract(m.data,'$.tokens.output'),0)+coalesce(json_extract(m.data,'$.tokens.reasoning'),0),
  json_extract(m.data,'$.time.created'), json_extract(m.data,'$.time.completed') from message m join session s on s.id=m.session_id
  where s.directory='$dir' and json_extract(m.data,'$.role')='assistant' and json_extract(m.data,'$.time.completed') is not null and json_extract(m.data,'$.tokens.output')>0
  order by m.time_created desc limit 1"
`;
