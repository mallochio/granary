# Contributing

## Setup

```bash
bun install
bun test src
bun run test:coverage   # requires ≥80% line coverage
```

## Workflow

- Prefer small, focused PRs
- Add or update tests under `src/` for behavior changes
- Run `bun run lint` before pushing

## Documentation

Product and architecture reference: [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md).

## Tests

```bash
bun test src
bun run test:tui          # TUI unit + integration tests
bun run test:pipeline     # serial social-persistence tests (flake guard)
```

Coverage gate: `bun run test:coverage` (see `scripts/check-coverage.ts`).

## TUI (macOS)

Granary ships two OpenTUI surfaces:

- **`granary chat --tui`** — chat-only REPL (default scope: all meetings)
- **`granary browse`** / **`granary open [id]`** — legacy full meeting browser

Both require a real TTY. From source:

```bash
export GRANARY_HOME=/tmp/granary-tui-demo
granary import ./sample.mp4 "Demo"
granary process <id> --demo
granary chat --tui
```

Headless TUI tests use `@opentui/core/testing` (`src/tui/tui-test-harness.ts`). Run them anywhere:

```bash
bun run test:tui
```

Manual macOS smoke (optional):

```bash
bash scripts/tui-smoke.sh
```

See [docs/TUI_SMOKE_CHECKLIST.md](docs/TUI_SMOKE_CHECKLIST.md).
