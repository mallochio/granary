#!/bin/bash
set -euo pipefail

tmp=$(mktemp)
bun test apps/tui/src > "$tmp" 2>&1 || true

fail=$(grep -oE '^[ \t]*[0-9]+ fail' "$tmp" | awk '{print $1}' | tail -1)
pass=$(grep -oE '^[ \t]*[0-9]+ pass' "$tmp" | awk '{print $1}' | tail -1)

fail=${fail:-0}
pass=${pass:-0}

if [[ "$fail" == "0" && "$pass" == "0" ]]; then
    fail=999
fi

echo "METRIC failing_tests=$fail"
echo "METRIC tests_passed=$pass"

rm "$tmp"
