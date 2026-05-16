# Granary

Granary is a TypeScript/OpenTUI meeting analysis app: a terminal-native Granola-style assistant that imports meeting recordings, diarizes speakers, prepares single-speaker video clips for Interhuman social-signal analysis, synthesizes a meeting timeline, generates notes, and supports chat over the meeting.

The previous Swift/OpenOats implementation lives in `legacy/`.

## Quick start

```bash
bun install
bun test
bun apps/tui/src/cli/index.ts doctor
bun apps/tui/src/cli/index.ts import ./meeting.mp4 "Planning"
bun apps/tui/src/cli/index.ts open
```

## Status

The TypeScript rewrite is under active TDD development. Interhuman live integration is intentionally not verified until an API key is provided.
