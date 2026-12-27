#!/usr/bin/env bash
# Every check for this repo, side by side: npm test
# Runs before each push (.githooks/pre-push). Prints output only for what fails.
set -uo pipefail
cd "$(dirname "$0")/.."

checks=(
  "npm run --silent validate"
  "npm run --silent images:audit"
  "npm run --silent factcheck"
  "npm run --silent lint"
  "npm run --silent typecheck"
  "npm run --silent brand:check"
  "npm run --silent exits:check"
  "npm run --silent town:services -- --check"
  "npm run --silent test:unit"
  "npm run --silent build"
)

logs="$(mktemp -d)"
trap 'rm -rf "$logs"' EXIT
pids=()
for i in "${!checks[@]}"; do
  ${checks[$i]} >"$logs/$i" 2>&1 &
  pids+=($!)
done

failed=0
for i in "${!checks[@]}"; do
  if wait "${pids[$i]}"; then
    echo "ok    ${checks[$i]#npm run --silent }"
  else
    failed=1
    echo "FAIL  ${checks[$i]#npm run --silent }"
    tail -40 "$logs/$i"
  fi
done
exit $failed
