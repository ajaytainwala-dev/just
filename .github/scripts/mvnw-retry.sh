#!/usr/bin/env bash
# Run Maven (prefer preinstalled mvn in CI to avoid Central 429 rate-limits on
# mvnw zip downloads) with exponential backoff for transient network flakes.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MAX="${MVNW_RETRY_MAX:-5}"

if command -v mvn >/dev/null 2>&1; then
  MVN_CMD=(mvn)
else
  MVN_CMD=(bash "$ROOT/mvnw")
fi

attempt=1
while true; do
  if "${MVN_CMD[@]}" "$@"; then
    exit 0
  fi
  if [ "$attempt" -ge "$MAX" ]; then
    echo "Maven failed after $MAX attempt(s)" >&2
    exit 1
  fi
  delay=$((attempt * 5))
  echo "Maven failed (attempt $attempt/$MAX); retrying in ${delay}s..." >&2
  sleep "$delay"
  attempt=$((attempt + 1))
done
