# Rich TUI — what shipped and what’s next

**Design direction** (from Anthropic frontend-design skill, adapted for terminal): warm editorial “grain ledger” — charcoal base (`#1a1612`), wheat accent (`#c9a227`), sage/terracotta status colors. Avoid generic purple-gradient AI chrome.

## Shipped (this iteration)

| Piece | Role |
|-------|------|
| `granary-tui-theme.ts` | Palette + status colors |
| `rich-tui-view.ts` | View model: header, tabs, styled content lines |
| `rich-opentui-mount.ts` | OpenTUI shell: ASCII title, `TabSelect`, `ScrollBox`, footer |
| `opentui-interactive.ts` | Keyboard loop + mouse scrollbars |

**UX:** `granary` / `granary open` → full-screen OpenTUI with library list, tabbed meeting screens, styled transcript/notes/social/chat, contextual footer hints.

## Phase 2 — Interaction polish ✅

1. **Stable component tree** — `RichTuiShell` mounts once; updates subtitle, tabs, `Select`, `ScrollBox`, footer in place.
2. **Focused chat input** — `InputRenderable` on chat tab; Enter submits; global keys deferred while typing.
3. **Mouse** — `Select` for library (click + scroll); `TabSelect` for screens; `ScrollBox` scrollbars.
4. **Tab sync** — Click tabs (`SELECTION_CHANGED`); `1`–`6` jump keys; letter shortcuts (`t`/`n`/…) unchanged.

## Phase 3 — Content richness

1. **Tree-sitter / Markdown** — Render `notes.md` with `Markdown` renderable.
2. **Transcript styling** — Speaker color rotation, signal badges as styled chips.
3. **Timeline scrubber** — Mini timeline bar linking transcript ↔ social (read-only).
4. **Memory pane** — In-TUI `memory search` results without leaving app.

## Phase 4 — Product CLI reunification

1. Re-expose **`granary chat --all`** and **`granary export`** behind minimal runtime flags.
2. **`granary logs <id>`** — Processing progress in a live TUI panel.
3. **Meet capture** — macOS `granary meet` entry wired to same TUI after stop.

## Phase 5 — Distribution

1. CI smoke: `createTestRenderer` + mock keys (`q` quit) on Linux.
2. Terminal theme detection — Soften colors when `TERM` lacks truecolor.
3. Screenshot / demo GIF in README from test renderer frames.

## Success metrics

- User opens processed meeting and completes one chat turn without reading `--help`.
- No regression: `bun test apps/tui/src`, coverage ≥ 80%.
- TUI startup &lt; 300ms on demo meeting (informal).
