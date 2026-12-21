#!/usr/bin/env bash
# Runs the Maestro smoke flows in the booted iOS Simulator against the seeded local stack.
# Expects: `pnpm dev` (stack + API) and `pnpm seed` done, and the app installed in the Simulator
# (`pnpm mobile`, press `i`, then keep Metro running).
set -euo pipefail
cd "$(dirname "$0")"

if ! curl -fsS http://localhost:4000/health >/dev/null; then
  echo "The API is not running on http://localhost:4000. Run 'pnpm dev' first." >&2
  exit 1
fi

maestro test event-journey.yaml community-journey.yaml
