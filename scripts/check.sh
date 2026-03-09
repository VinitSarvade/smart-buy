#!/bin/bash
# Single entry point for hooks and CI. Keep it under ~2 minutes; move slow checks to CI.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
fail=()
run() { "$@" || fail+=("$*"); }
[ -d node_modules ] || run bun install
run bash -c "bunx tsc --noEmit"
run bash -c "bun run lint"
if [ ${#fail[@]} -gt 0 ]; then echo "FAILED:"; printf "  %s\n" "${fail[@]}"; exit 1; fi
