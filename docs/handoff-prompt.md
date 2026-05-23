# Agent handoff

Active app: `apps/tui/src`. **Canonical CLI/TUI:** [spec.md](./spec.md).

## Workflow

1. `granary import` → `granary process` (use `--demo` without APIs)
2. `granary` or `granary open <id>` for OpenTUI
3. `granary memory search` for cross-meeting recall

## Constraints

- Keep `bun test apps/tui/src` green; coverage ≥80%
- No secrets in repo
- Prefer minimal diffs; default runtime is `minimal-runtime.ts`

## Key files

| Path | Role |
|------|------|
| `apps/tui/src/cli/minimal-runtime.ts` | Default CLI router |
| `apps/tui/src/tui/rich-opentui-shell.ts` | OpenTUI shell |
| `apps/tui/src/pipeline/process-meeting.ts` | Pipeline |
| `docs/spec.md` | Current product spec |

Legacy Swift paths are not part of the default product. Extra commands exist in `build-runtime.ts` but are not wired in `index.ts`.
