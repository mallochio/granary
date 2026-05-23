import type { GranaryExtension } from "../apps/tui/src/extension-api/extension-registry"

const extension: GranaryExtension = (granary) => {
  granary.registerTranscriptionProvider("noop-stt", {
    async transcribe() {
      return { speakers: [], segments: [] }
    },
  })
}

export default extension
