# Granary spec (current)

Minimal reference for the **default** `granary` binary (`apps/tui/src/cli/index.ts`). Code in `build-runtime.ts` may expose extra commands; they are not routed by the default runtime.

## Product

Local-first meeting intelligence: **import** media → **process** (STT, optional social, notes, memory index) → **browse** in OpenTUI → **search** past meetings.

Stack: Bun, TypeScript, OpenTUI, SQLite (`~/.granary`), ffmpeg/ffprobe.

## CLI

| Command | Purpose |
|---------|---------|
| `granary` | Open TUI (meeting library) |
| `granary open [id] [screen]` | TUI; optional meeting + screen |
| `granary open <id> --print` | Plain-text snapshot (no TUI) |
| `granary import <path> [title]` | Import media; prints meeting id |
| `granary process <id> [--demo] [--from <stage>]` | Run pipeline |
| `granary list` | List meetings (id, status, title) |
| `granary delete <id>` | Remove meeting + files |
| `granary doctor` | Check env, ffmpeg, providers |
| `granary memory search <query>` | Hybrid FTS + local embeddings |
| `granary rename-speaker <id> <speaker-id> <label>` | Relabel speaker in artifacts |

**Environment:** `GRANARY_HOME` (default `~/.granary`), `.env` for API keys. See [provider-setup.md](./provider-setup.md).

**Providers (typical):** Mistral Voxtral (STT), Interhuman (social, optional), OpenRouter / DeepSeek (notes + chat).

## TUI (OpenTUI)

Requires a TTY. Warm “grain ledger” theme; stable shell (`RichTuiShell`).

### Library

- **Select** list: click or ↑↓, **Enter** to open
- **q** quit

### Meeting

| Input | Action |
|-------|--------|
| **1–6** | Overview, Transcript, Social, Notes, Chat, Help |
| **t / n / s / c / ?** | Same screens (letter shortcuts) |
| **Tab** | Next screen |
| **j / k** | Scroll content |
| **b** | Back to library |
| **q** | Quit |

**Chat tab:** type in the input bar, **Enter** to ask (uses meeting transcript + notes as context).

## Storage

On-disk layout: [granary-storage-format.md](./granary-storage-format.md) (v1.1).

## Not in default CLI

Available in codebase / future phases only:

- `granary chat`, `granary record`, `granary meet`, `granary config`, `granary logs`, `granary export`, `granary open-media`, `granary import-ics`

See [rich-tui-plan.md](./rich-tui-plan.md) for TUI follow-ups; [roadmap.md](./roadmap.md) for engineering history.

## Tests

```bash
bun test apps/tui/src
bun run test:coverage   # ≥80% line coverage
```
