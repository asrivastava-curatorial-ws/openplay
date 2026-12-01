#!/usr/bin/env bash
# Starts a virtual display + preview server, runs the WebKitGTK screenshot tour, then cleans up.
# Usage: tests/e2e/run-shots.sh steps.json out_dir
set -u
cd "$(dirname "$0")/../.."
STEPS=${1:-/tmp/steps.json}; OUT=${2:-/tmp/shots}
Xvfb :99 -screen 0 1400x1000x24 >/dev/null 2>&1 & XPID=$!
npx vite preview --port 4173 --strictPort >/tmp/preview.log 2>&1 & VPID=$!
for i in $(seq 1 30); do curl -s -o /dev/null http://localhost:4173/ && break; sleep 0.3; done
DISPLAY=:99 timeout ${SHOT_TIMEOUT:-500} python3 tests/e2e/shots.py http://localhost:4173 "$OUT" "$STEPS"
kill $VPID $XPID 2>/dev/null; pkill -f WebKitWebDriver 2>/dev/null; pkill -f MiniBrowser 2>/dev/null
exit 0
