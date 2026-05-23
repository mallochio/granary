import { describe, expect, test } from "bun:test"

import { createTuiModel } from "./open-tui-app"

describe("createTuiModel", () => {
  test("creates a meeting dashboard model for OpenTUI rendering", () => {
    const model = createTuiModel({ meetings: [{ id: "m1", title: "Planning", status: "processed" }] })

    expect(model.title).toBe("Granary")
    expect(model.panes[0]).toEqual({ title: "Meetings", lines: ["> Planning processed"] })
  })
})
