# TUI smoke checklist (macOS)

Use after `bash scripts/tui-smoke.sh` or your own processed meeting.

## Setup

```bash
export GRANARY_HOME=/tmp/granary-tui-smoke   # or path from tui-smoke.sh
granary doctor
```

## Chat-only (`granary chat --tui`)

- [ ] Header shows **Granary Chat**
- [ ] Default scope is **All meetings** (no meeting id arg)
- [ ] Type a question → assistant reply appears
- [ ] Press **a** → scope toggles to **This meeting** / **All meetings**
- [ ] Prefix `/all …` works in input
- [ ] **q** quits cleanly

## Legacy browser (`granary browse` or `granary open <id>`)

- [ ] Library lists meetings; **Enter** opens one
- [ ] Tabs **1–6** (or **t/n/s/c/?**) switch screens
- [ ] **Tab** cycles screens
- [ ] **j/k** scroll long transcript/notes
- [ ] Chat tab: scope **a**, `/all` query, sources line when applicable
- [ ] **b** returns to library; **q** quits

## Automated regression

```bash
bun run test:tui
bun run smoke:tui
```
