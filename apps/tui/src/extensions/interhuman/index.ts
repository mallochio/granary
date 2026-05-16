import type { GranaryExtension } from "../../extension-api/extension-registry"

const interhumanExtension: GranaryExtension = async (granary) => {
  granary.registerSocialAnalysisProvider("interhuman", {
    async analyzeClip() {
      return { signals: [] }
    },
  })
}

export default interhumanExtension
