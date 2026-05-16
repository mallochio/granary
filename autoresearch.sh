#!/bin/bash
set -euo pipefail

# Run tests and capture output
output=$(bun test apps/tui/src 2>&1) || true

# Extract pass/fail counts from test summary lines
pass_count=$(echo "$output" | grep -oE "^[[:space:]]*[0-9]+ pass" | grep -oE "[0-9]+" | head -1)
fail_count=$(echo "$output" | grep -oE "^[[:space:]]*[0-9]+ fail" | grep -oE "[0-9]+" | head -1)

# Default to 0 if not found
pass_count=${pass_count:-0}
fail_count=${fail_count:-0}

echo "METRIC failing_tests=$fail_count"
echo "METRIC tests_passed=$pass_count"
