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
```

Coverage gate: `bun run test:coverage` (see `scripts/check-coverage.ts`).
