import type { GranaryExtension } from "../apps/tui/src/extension-api/extension-registry"
import { appendFile, mkdir } from "node:fs/promises"
import { join } from "node:path"

/**
 * Example exporter: writes a Notion-ready markdown stub when a meeting finishes processing.
 * Copy to ~/.granary/extensions/notion-extension.ts and set NOTION_EXPORT_DIR.
 */
const extension: GranaryExtension = (granary) => {
  granary.registerExporter?.("notion-stub", {
    async export(input) {
      const exportDir = process.env.NOTION_EXPORT_DIR ?? join(input.meetingPath, "exports")
      await mkdir(exportDir, { recursive: true })
      await Bun.write(join(exportDir, "notion.md"), `# ${input.meeting.title}\n\n${await Bun.file(input.notesPath ?? "").text().catch(() => "")}\n`)
      await appendFile(join(input.meetingPath, "exports.log"), `${new Date().toISOString()} notion-stub exported\n`).catch(() => {})
    },
  })

  granary.on?.("meeting.processed", async (event) => {
    if (event.name !== "meeting.processed") return
    await appendFile(join(event.meetingPath, "exports.log"), `${new Date().toISOString()} meeting.processed hook\n`).catch(() => {})
  })
}

export default extension
