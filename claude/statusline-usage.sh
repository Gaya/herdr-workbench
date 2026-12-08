#!/bin/sh
# Claude Code status line. Saves, for the herdr status bar and agents list
# (mods/claude-status, mods/my-agents):
# - the 5-hour / weekly rate limits (fallback for Claude's usage API), and
# - this session's context window usage, per herdr terminal (HC_TERMINAL_ID).
input=$(cat)
cache="$HOME/.claude/usage-cache.json"
limits=$(printf '%s' "$input" | jq -c 'select(.rate_limits != null) | {rate_limits, captured_at: now}' 2>/dev/null)
if [ -n "$limits" ]; then
  printf '%s\n' "$limits" > "$cache.tmp" && mv "$cache.tmp" "$cache"
fi
if [ -n "$HC_TERMINAL_ID" ]; then
  dir="$HOME/.claude/herdr-context"
  mkdir -p "$dir"
  ctx=$(printf '%s' "$input" | jq -c 'select(.context_window != null) | {context_window, session_id, captured_at: now}' 2>/dev/null)
  if [ -n "$ctx" ]; then
    file="$dir/$HC_TERMINAL_ID.json"
    printf '%s\n' "$ctx" > "$file.tmp" && mv "$file.tmp" "$file"
  fi
  # Terminals are reused by id; drop files of sessions gone for over a day.
  find "$dir" -name '*.json' -mtime +1 -delete 2>/dev/null
fi
# Claude Code's own status line: model, context use, and plan limits.
# Rate limits fall back to the cache when this update has none.
printf '%s' "$input" | jq -r --slurpfile cache "$cache" '
  def k: if . >= 1000000 then "\(. / 100000 | floor / 10)M"
         elif . >= 1000 then "\(. / 1000 | floor)k" else "\(.)" end;
  # 8-cell bar, green under 50%, yellow under 80%, red from 80%.
  def bar: (. / 12.5 | round | if . > 8 then 8 elif . < 0 then 0 else . end) as $n
    | (if . >= 80 then "31" elif . >= 50 then "33" else "32" end) as $c
    | "\u001b[\($c)m" + ([range($n)] | map("■") | join(""))
      + "\u001b[2m" + ([range(8 - $n)] | map("□") | join("")) + "\u001b[0m";
  # Time until a limit resets, as the herdr status bar shows it: 42m, 3h05m, 2d4h.
  def left: (if . == null then null elif type == "number" then (if . < 1e12 then . else . / 1000 end)
             else (sub("\\.[0-9]+"; "") | sub("Z$"; "") | . + "Z" | fromdateiso8601? ) end) as $at
    | if $at == null then "?" else ($at - now | floor) as $s
      | if $s <= 0 then "reset"
        elif $s < 3600 then "\([1, ($s / 60 | floor)] | max)m"
        elif $s < 86400 then "\($s / 3600 | floor)h\($s % 3600 / 60 | floor | tostring | if length < 2 then "0" + . else . end)m"
        else "\($s / 86400 | floor)d\($s % 86400 / 3600 | floor)h" end end;
  # A limit: bar, percent, and dimmed time to reset; 0% once it has reset.
  def limit($name): (.resets_at | left) as $l
    | (if $l == "reset" then 0 else (.used_percentage // 0 | round) end) as $p
    | "\($name) \($p | bar) \($p)% \u001b[2m\($l)\u001b[0m";
  (.rate_limits // ($cache[0].rate_limits)) as $rl
  | [ ([.model.display_name, (.effort.level | select(. != null and . != "") | "\u001b[2m\(.)\u001b[0m")]
       | map(select(. != null)) | join(" ")),
      ($rl.five_hour | select(. != null) | limit("5h")),
      ($rl.seven_day | select(. != null) | limit("wk")),
      (.context_window | select(. != null)
        | (.current_usage // {}) as $u
        | (($u.input_tokens // 0) + ($u.cache_creation_input_tokens // 0) + ($u.cache_read_input_tokens // 0)) as $used
        | (.used_percentage // 0) as $p | "ctx \($p | bar) \($p)% \u001b[2m\($used | k)/\(.context_window_size | k)\u001b[0m")
    ] | map(select(. != null and . != "")) | join(" · ")
' 2>/dev/null || printf '%s' "$input" | jq -r '.model.display_name // ""' 2>/dev/null
