import { appendFile } from "node:fs/promises"
import { join } from "node:path"

import { buildChatPrompt } from "./chat"

export async function chatWithMeeting(input: {
  meetingPath: string
  question: string
  llmProvider: { complete(prompt: string): Promise<{ text: string }> }
}): Promise<string> {
  const _meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json()
  const transcript = await Bun.file(join(input.meetingPath, "analysis", "transcript.normalized.json")).json()
  const timeline = await Bun.file(join(input.meetingPath, "analysis", "timeline.json")).json()

  // Build transcript rows with signal IDs from timeline
  const transcriptRows = transcript.segments.map((segment: { speakerId: string; startMs: number; text: string }) => {
    const signalIds = timeline
      .filter((event: { type: string; transcriptSegmentId?: string }) => event.type === "social_signal" && event.transcriptSegmentId === segment.id)
      .map((event: { socialSignalId?: string }) => event.socialSignalId ?? "")
      .filter(Boolean)
    return { ...segment, signalIds }
  })

  // Extract social signals from timeline
  const socialSignals = timeline
    .filter((event: { type: string }) => event.type === "social_signal")
    .map((event: { socialSignalId?: string; signal?: string }) => ({
      id: event.socialSignalId ?? "",
      signal: event.signal ?? "",
    }))

  const prompt = buildChatPrompt({
    question: input.question,
    transcriptRows,
    socialSignals,
  })

  const answer = await input.llmProvider.complete(prompt)

  // Persist to chat.jsonl
  const chatPath = join(input.meetingPath, "chat.jsonl")
  await appendFile(chatPath, `${JSON.stringify({ role: "user", content: input.question, timestamp: new Date().toISOString() })}\n`)
  await appendFile(chatPath, `${JSON.stringify({ role: "assistant", content: answer.text, timestamp: new Date().toISOString() })}\n`)

  return answer.text
}
