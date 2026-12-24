#!/bin/sh
set -eu
node server/dist/worker.js &
worker_pid=$!
node server/dist/index.js &
api_pid=$!
trap 'kill "$worker_pid" "$api_pid" 2>/dev/null || true' INT TERM
while kill -0 "$worker_pid" 2>/dev/null && kill -0 "$api_pid" 2>/dev/null; do
  sleep 1
done
kill "$worker_pid" "$api_pid" 2>/dev/null || true
wait || true
exit 1
