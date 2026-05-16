#!/bin/bash
set -euo pipefail

output=$(bun test apps/tui/src 2>&1)
status=$?
printf '%s\n' "$output"

if [ "$status" -eq 0 ]; then
  failing=0
else
  failing=$(printf '%s\n' "$output" | grep -Eo '[0-9]+ fail' | tail -1 | awk '{print $1}')
  failing=${failing:-1}
fi
passed=$(printf '%s\n' "$output" | grep -Eo '[0-9]+ pass' | tail -1 | awk '{print $1}')
passed=${passed:-0}

printf 'METRIC failing_tests=%s\n' "$failing"
printf 'METRIC tests_passed=%s\n' "$passed"

exit "$status"
