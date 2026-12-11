#!/bin/bash
# Keeps the whole-sign test pages running until every clip is done. Harness only: it never reads a score.
# Added Dec 11, 2026 after all three pages died in setup with "Failed to fetch" (see ../DEVIATIONS.md).
# It does NOT change serve.mjs, run.html or score.mjs (all hashed in FROZEN-HASHES.txt).
# What it does:
#   - starts serve.mjs on PORT if nothing answers there
#   - starts WORKERS headless Chrome pages (run.html?worker=k&of=WORKERS), fresh throwaway profiles in PROFILE_DIR
#   - if a page saves wsfailed-k.json (setup or save failed), moves that file to eval/out/ws-setup-failures/
#     with a time stamp, and restarts that page; finished clips are skipped by run.html itself
#   - pauses new restarts while the 1-minute load average is above MAX_LOAD
#   - restarts serve.mjs if it stops answering, and restarts every unfinished page if no new row is
#     saved for STALL_MIN minutes (a hung setup download or a dead server leaves no wsfailed file)
#   - stops when wsfinished-0..WORKERS-1 all exist, or after MAX_RESTARTS restarts per page
#     (then it stops every page it started, so nothing runs unwatched)
# The stall and server restarts were added after code review on Dec 11 and have not run in a real test yet.
# Run: bash eval/whole-signs/supervise.sh <profile-dir> [workers=2] [port=8814]
set -u
cd "$(dirname "$0")/../.."
PROFILE_DIR="${1:?give a throwaway folder for Chrome profiles and logs}"
WORKERS="${2:-2}"; PORT="${3:-8814}"
MAX_LOAD="${MAX_LOAD:-20}"; MAX_RESTARTS="${MAX_RESTARTS:-8}"; STALL_MIN="${STALL_MIN:-10}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT="eval/out"; SET_ASIDE="$OUT/ws-setup-failures"
mkdir -p "$PROFILE_DIR" "$SET_ASIDE"
say() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
load1() { sysctl -n vm.loadavg | awk '{print int($2)}'; }

rows() { ls "$OUT" | grep -cE '^ws-[0-9]+\.json$'; }
ensure_server() {
  if ! curl -s -m 5 "http://127.0.0.1:$PORT/state" >/dev/null; then
    node eval/whole-signs/serve.mjs "$PORT" >> "$PROFILE_DIR/serve.log" 2>&1 &
    say "started serve.mjs pid $! on $PORT"; sleep 2
  fi
}
ensure_server

declare -a PIDS RESTARTS
start_worker() {
  local k=$1 n=${RESTARTS[$1]:-0}
  local prof="$PROFILE_DIR/chrome-w$k-r$n"
  "$CHROME" --headless=new --user-data-dir="$prof" --no-first-run --disable-background-timer-throttling \
    --disable-renderer-backgrounding --log-net-log="$PROFILE_DIR/netlog-w$k-r$n.json" \
    "http://127.0.0.1:$PORT/eval/whole-signs/run.html?worker=$k&of=$WORKERS" >> "$PROFILE_DIR/chrome-w$k.log" 2>&1 &
  PIDS[$k]=$!
  say "worker $k start #$n pid ${PIDS[$k]}"
}
stop_worker() { local p=${PIDS[$1]:-}; [ -n "$p" ] && kill "$p" 2>/dev/null; sleep 2; [ -n "$p" ] && kill -9 "$p" 2>/dev/null; return 0; }
trap 'for k in $(seq 0 $((WORKERS-1))); do stop_worker $k; done; say "stopped by signal"; exit 1' INT TERM

for k in $(seq 0 $((WORKERS-1))); do RESTARTS[$k]=0; start_worker $k; done
last_rows=$(rows); last_change=$(date +%s)
while :; do
  sleep 30
  ensure_server
  n=$(rows); now=$(date +%s)
  if [ "$n" != "$last_rows" ]; then last_rows=$n; last_change=$now; fi
  if [ $((now - last_change)) -ge $((STALL_MIN * 60)) ]; then
    say "no new row for $STALL_MIN min at $n rows: restarting unfinished pages"
    for k in $(seq 0 $((WORKERS-1))); do
      [ -f "$OUT/wsfinished-$k.json" ] && continue
      stop_worker $k; RESTARTS[$k]=$(( ${RESTARTS[$k]} + 1 )); start_worker $k
    done
    last_change=$now
  fi
  done_all=1
  for k in $(seq 0 $((WORKERS-1))); do
    [ -f "$OUT/wsfinished-$k.json" ] || done_all=0
    if [ -f "$OUT/wsfailed-$k.json" ]; then
      stamp=$(date '+%Y%m%d-%H%M%S')
      say "worker $k failed: $(cat "$OUT/wsfailed-$k.json" | head -c 200)"
      mv "$OUT/wsfailed-$k.json" "$SET_ASIDE/wsfailed-$k-$stamp.json"
      stop_worker $k
      RESTARTS[$k]=$(( ${RESTARTS[$k]} + 1 ))
      if [ "${RESTARTS[$k]}" -gt "$MAX_RESTARTS" ]; then
        say "worker $k: too many restarts, giving up"
        for j in $(seq 0 $((WORKERS-1))); do stop_worker $j; done
        exit 2
      fi
      while [ "$(load1)" -gt "$MAX_LOAD" ]; do say "load $(load1) > $MAX_LOAD, waiting"; sleep 60; done
      start_worker $k
    fi
  done
  if [ $done_all = 1 ]; then
    say "all $WORKERS workers finished"
    for k in $(seq 0 $((WORKERS-1))); do stop_worker $k; done
    exit 0
  fi
  say "rows saved: $(rows)  load: $(load1)"
done
