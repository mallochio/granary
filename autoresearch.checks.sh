#!/bin/bash
set -euo pipefail

# Run tests — suppress verbose output, only show failures
bun test apps/tui/src 2>&1 | tail -50
