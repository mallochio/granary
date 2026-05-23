import { describe, expect, test } from "bun:test"

import { createExtensionHost } from "./extension-host"

describe("extension host v2", () => {
  test("dispatches meeting.processed to subscribers and exporters", async () => {
    const host = createExtensionHost()
    const events: string[] = []

    await host.load(async (api) => {
      api.on?.("meeting.processed", async () => {
        events.push("handler")
      })
      api.registerExporter?.("test", {
        async export() {
          events.push("exporter")
        },
      })
    })

    await host.emit({
      name: "meeting.processed",
      meeting: {
        id: "m1",
        title: "Sync",
        status: "processed",
        sourceMediaPath: "x",
        localPath: "/tmp/m1",
        createdAt: "now",
        updatedAt: "now",
        speakers: [],
        media: { kind: "video", originalPath: "media/original.mp4" },
      },
      meetingPath: "/tmp/m1",
    })

    expect(events).toEqual(["handler", "exporter"])
  })
})
