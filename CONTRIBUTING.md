# Contributing

## Checks

PRs must pass CI:

- `bun test apps/tui/src`
- `bun run test:coverage` (≥80% line coverage)
- `bun run typecheck`
- `bun run lint`

## Develop

```bash
bun install
bun test apps/tui/src
bun run test:coverage
```

## Docs

Product reference: [docs/spec.md](docs/spec.md).

Extensions: [docs/extensions.md](docs/extensions.md).

Releases: tag a release to build standalone binaries via `.github/workflows/release-granary-dmg.yml`.
