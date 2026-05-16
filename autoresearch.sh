#!/bin/bash
set -euo pipefail

tmp=$(mktemp)
# Run tests, always succeeding so we can parse output
bun test apps/tui/src > "$tmp" 2>&1 || true

# Extract fail count (last occurrence to avoid inner matches)
fail=$(grep -oE '^[ \t]*[0-9]+ fail' "$tmp" | awk '{print $1}' | tail -1)
# Extract pass count (last occurrence)
pass=$(grep -oE '^[ \t]*[0-9]+ pass' "$tmp" | awk '{print $1}' | tail -1)

fail=${fail:-0}
pass=${pass:-0}

# If both are 0, it means tests failed to compile or run completely
if [[ "$fail" == "0" && "$pass" == "0" ]]; then
    fail=999
fi

echo "METRIC failing_tests=$fail"
echo "METRIC tests_passed=$pass"

rm "$tmp"
