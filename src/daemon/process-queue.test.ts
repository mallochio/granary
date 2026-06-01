import { describe, expect, test } from "bun:test"

import { processQueue } from "./process-queue"

describe("processQueue", () => {
  test("runs two jobs sequentially", async () => {
    const order: string[] = []
    const releaseFirst = Promise.withResolvers<void>()
    const releaseSecond = Promise.withResolvers<void>()
    const firstDone = Promise.withResolvers<void>()
    const secondDone = Promise.withResolvers<void>()

    processQueue.enqueue("meeting-1", async () => {
      order.push("meeting-1-start")
      await releaseFirst.promise
      order.push("meeting-1-end")
      firstDone.resolve()
    })

    processQueue.enqueue("meeting-2", async () => {
      order.push("meeting-2-start")
      await releaseSecond.promise
      order.push("meeting-2-end")
      secondDone.resolve()
    })

    await Bun.sleep(10)
    expect(order).toEqual(["meeting-1-start"])

    releaseFirst.resolve()
    await firstDone.promise

    await new Promise<void>((resolve) => {
      const check = () => {
        if (order.includes("meeting-2-start")) {
          resolve()
          return
        }
        setTimeout(check, 1)
      }
      check()
    })
    expect(order).toEqual(["meeting-1-start", "meeting-1-end", "meeting-2-start"])

    releaseSecond.resolve()
    await secondDone.promise
    expect(order).toEqual([
      "meeting-1-start",
      "meeting-1-end",
      "meeting-2-start",
      "meeting-2-end",
    ])
  })
})
