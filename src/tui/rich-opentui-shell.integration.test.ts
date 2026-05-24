import { describe, expect, test } from "bun:test"

import { RichTuiShell } from "./rich-opentui-shell"
import { buildRichMeetingsListView } from "./rich-tui-view"
import { createTuiTestEnv, stripAnsi } from "./tui-test-harness"

describe("RichTuiShell integration", () => {
  test("renders library view without throwing", async () => {
    const env = await createTuiTestEnv({ width: 100, height: 24 })
    try {
      const shell = new RichTuiShell(env.renderer, env.renderer.root, {})
      shell.update(
        buildRichMeetingsListView({
          meetings: [{ id: "m1", title: "Planning", status: "processed" }],
          selectedIndex: 0,
        }),
      )
      await env.renderOnce()
      const frame = env.captureFrame()
      expect(stripAnsi(frame)).toContain("Planning")
      expect(stripAnsi(frame)).toContain("Meeting archive")
    } finally {
      env.destroy()
    }
  })
})
