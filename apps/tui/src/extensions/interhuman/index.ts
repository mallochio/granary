import type { GranaryExtension } from "../../extension-api/extension-registry"
import { InterhumanClient } from "../../providers/interhuman/interhuman-client"

export function createInterhumanExtension(input: {
  apiKey: string
  fetch: typeof fetch
  readFile(path: string): Promise<Blob>
}): GranaryExtension {
  return async (granary) => {
    const client = new InterhumanClient(input)
    granary.registerSocialAnalysisProvider("interhuman", client)
  }
}

const interhumanExtension: GranaryExtension = async (granary) => {
  granary.registerSocialAnalysisProvider("interhuman", {
    async analyzeClip() {
      return { signals: [] }
    },
  })
}

export default interhumanExtension
