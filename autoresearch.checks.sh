#!/bin/bash
set -euo pipefail
bun test apps/tui/src >/tmp/granary-autoresearch-checks.log 2>&1 || {
  tail -80 /tmp/granary-autoresearch-checks.log
  exit 1
}
