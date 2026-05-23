# Granary Extensions (API v2)

Granary extensions are plain TypeScript modules that default-export a registration function. They mirror the [Pi coding agent](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md) model at a smaller scale: **hooks + providers + exporters**, no fork required.

## Discovery

1. Built-in extensions (demo, Mistral, OpenRouter, Interhuman, Deepgram)
2. `~/.granary/extensions/*.ts`
3. `GRANARY_EXTENSIONS=/path/a.ts:/path/b.ts`

## API

```typescript
export default (granary) => {
  granary.on("meeting.imported", async (event) => {})
  granary.on("meeting.processing.stage", async (event) => {})
  granary.on("meeting.processed", async (event) => {})
  granary.on("meeting.failed", async (event) => {})

  granary.registerExporter("notion", {
    async export({ meeting, meetingPath, notesPath }) {},
  })

  granary.registerTranscriptionProvider("custom", { async transcribe() {} })
  granary.registerLlmProvider("custom", { async complete() {} })
  granary.registerCommand("my-cmd", { async run() { return { exitCode: 0 } } })
}
```

`EXTENSION_API_VERSION` is **2** (see `apps/tui/src/extension-api/version.ts`).

## Events

| Event | When |
|-------|------|
| `meeting.imported` | After `granary import` or `granary meet start` |
| `meeting.processing.stage` | Each pipeline stage start/complete/fail |
| `meeting.processed` | Pipeline succeeded |
| `meeting.failed` | Pipeline failed |

Exporters run automatically on `meeting.processed`.

## Example: Notion stub

See `examples/notion-extension.ts`. Copy to `~/.granary/extensions/` and set:

```bash
export NOTION_EXPORT_DIR=~/Notes/Granary
```

For a full Notion integration, call the Notion API or an MCP server from `registerExporter` — keep secrets in env, not in the repo.

## Trust model

Extensions run **in-process** with your Granary CLI. Only install extensions you trust (same as Pi).
