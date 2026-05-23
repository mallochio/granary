import { describe, expect, test } from "bun:test"

import { createInitialMeetingsListSession } from "./interactive-session"
import { buildRichMeetingsListView, buildRichTuiViewFromSession } from "./rich-tui-view"

describe("rich-tui-view", () => {
  test("builds meetings list with selection marker", () => {
    const view = buildRichMeetingsListView({
      meetings: [
        { id: "a", title: "Planning", status: "ready" },
        { id: "b", title: "Retro", status: "imported" },
      ],
      selectedIndex: 1,
    })

    expect(view.kind).toBe("meetings_list")
    expect(view.brandTitle).toBe("GRANARY")
    expect(view.content.length).toBeGreaterThan(2)
  })

  test("buildRichTuiViewFromSession maps list state", () => {
    const view = buildRichTuiViewFromSession({
      state: createInitialMeetingsListSession(1),
      meetings: [{ id: "m1", title: "Sync", status: "ready" }],
      chatHistory: [],
    })

    expect(view.kind).toBe("meetings_list")
    expect(view.footer).toContain("Enter")
  })
})
