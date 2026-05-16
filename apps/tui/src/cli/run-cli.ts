import { join } from "node:path"

import { processMeeting } from "../pipeline/process-meeting"

export async function runCli(args: string[], options: { granaryHome: string; runCommand?: (command: string[]) => Promise<void> }): Promise<{ exitCode: number }> {
  if (args[0] === "process" && args[2] === "--demo") {
    const meetingPath = join(options.granaryHome, "meetings", args[1])
    await processMeeting({
      meetingPath,
      runCommand: options.runCommand ?? (async () => {}),
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
            segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Demo transcript" }],
          }
        },
      },
      socialAnalysisProvider: {
        async analyzeClip() {
          return {
            signals: [
              {
                id: "s1",
                signal: "engagement",
                meetingStartMs: 1000,
                meetingEndMs: 2000,
                attribution: { type: "single_speaker_clip", speakerId: "speaker_a", confidence: 1 },
              },
            ],
          }
        },
      },
      llmProvider: { async complete() { return { text: "Demo summary" } } },
    })
    return { exitCode: 0 }
  }
  return { exitCode: 1 }
}
