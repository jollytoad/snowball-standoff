#!/bin/sh
# Start the dev server for Snowball Standoff and open it in a browser.
# ES modules need a web server; opening index.html directly will not work.

PORT="${PORT:-8123}"
URL="http://localhost:$PORT"

# Reuse an already-running server on the port instead of failing.
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Server already running on port $PORT"
else
  echo "Serving on $URL (Ctrl-C to stop)"
  python3 -m http.server "$PORT" &
  SERVER_PID=$!
  # Give the server a moment to accept connections.
  sleep 1
fi

# Open the game; ignore failure when no desktop browser is available.
open "$URL" 2>/dev/null || echo "Open $URL manually"

# Stay in the foreground while a freshly started server runs.
if [ -n "$SERVER_PID" ]; then
  trap 'kill $SERVER_PID 2>/dev/null; exit 0' INT TERM
  wait $SERVER_PID
fi
