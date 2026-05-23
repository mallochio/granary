import { EXTENSION_API_VERSION } from "./version"
import { createExtensionRegistry, type GranaryExtension } from "./extension-registry"
import type { MeetingEvent, MeetingEventHandler, MeetingEventName, MeetingExporter } from "./meeting-events"

export type ExtensionHost = ReturnType<typeof createExtensionHost>

export function createExtensionHost() {
  const registry = createExtensionRegistry()
  const handlers = new Map<MeetingEventName, MeetingEventHandler[]>()
  const exporters = new Map<string, MeetingExporter>()

  async function load(extension: GranaryExtension) {
    await registry.load(async (baseApi) => {
      const api = {
        ...baseApi,
        on(event: MeetingEventName, handler: MeetingEventHandler) {
          const list = handlers.get(event) ?? []
          list.push(handler)
          handlers.set(event, list)
        },
        registerExporter(id: string, exporter: MeetingExporter) {
          if (exporters.has(id)) throw new Error(`exporter "${id}" is already registered`)
          exporters.set(id, exporter)
        },
        getApiVersion() {
          return EXTENSION_API_VERSION
        },
      }
      await extension(api)
    })
  }

  async function emit(event: MeetingEvent) {
    for (const handler of handlers.get(event.name) ?? []) {
      await handler(event)
    }
    if (event.name === "meeting.processed") {
      for (const exporter of exporters.values()) {
        await exporter.export({
          meeting: event.meeting,
          meetingPath: event.meetingPath,
          notesPath: event.notesPath,
          timelinePath: event.timelinePath,
        })
      }
    }
  }

  return { registry, load, emit }
}
