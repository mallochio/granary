#!/bin/bash
set -euo pipefail
bun build --target=bun apps/tui/src/cli/index.ts --outdir dist >/dev/null
