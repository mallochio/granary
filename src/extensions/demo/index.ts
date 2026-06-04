import type { GranaryExtension } from "../../extension-api/extension-registry"
import { createDemoVisionLlmProvider } from "../../providers/llm/demo-vision-llm-provider"

const demoExtension: GranaryExtension = async (granary) => {
  granary.registerTranscriptionProvider("demo", {
    async transcribe() {
      return {
        speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
        segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Demo transcript" }],
      }
    },
  })
  granary.registerSocialAnalysisProvider("demo", {
    async analyzeClip() {
      return { signals: [{ signal: "engagement", startMs: 0, endMs: 1000, probability: "high" }] }
    },
  })
  granary.registerLlmProvider("demo", {
    async complete() {
      return { text: "Demo summary" }
    },
  })
  granary.registerVisionLlmProvider("demo", createDemoVisionLlmProvider())
}

export default demoExtension
