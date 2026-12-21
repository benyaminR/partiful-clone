#!/usr/bin/env bash
# Runs the Maestro smoke flows in the booted iOS Simulator against the seeded local stack.
# Expects: `pnpm dev` (stack + API) and `pnpm seed` done, and a development build of the app in the
# Simulator (`pnpm --filter ./apps/mobile exec expo run:ios`, keeping its Metro running).
set -euo pipefail
cd "$(dirname "$0")"

if ! curl -fsS http://localhost:4000/health >/dev/null; then
  echo "The API is not running on http://localhost:4000. Run 'pnpm dev' first." >&2
  exit 1
fi

maestro test event-journey.yaml community-journey.yaml
