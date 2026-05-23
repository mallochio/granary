# Contributing

## Required checks

All PRs must pass GitHub Actions **CI**:

- `bun test apps/tui/src`
- `bun run test:coverage` (≥80% line coverage)
- `bun run typecheck`
- `bun run lint`

## Development

```bash
bun install
bun test apps/tui/src
bun run test:coverage
```

## Extensions

See [docs/extensions.md](docs/extensions.md).

## Releases

Tag a GitHub release to build **Granary-ts.dmg** via `.github/workflows/release-granary-dmg.yml`.

Legacy Swift DMG uses `.github/workflows/release-dmg.yml` until deprecated.
