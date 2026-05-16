import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { buildExtractAudioCommand } from "../utils/ffmpeg"
import { synthesizeTimeline, type SocialSignal, type TranscriptSegment } from "./synthesize-timeline"

export async function processMeeting(input: {
  meetingPath: string
  runCommand(command: string[]): Promise<void>
  transcriptionProvider: { transcribe(audioPath: string): Promise<{ speakers: unknown[]; segments: TranscriptSegment[] }> }
  socialAnalysisProvider: { analyzeClip(clipPath: string): Promise<{ signals: SocialSignal[] }> }
  llmProvider: { complete(prompt: string): Promise<{ text: string }> }
}): Promise<void> {
  const analysisPath = join(input.meetingPath, "analysis")
  await mkdir(analysisPath, { recursive: true })

  try {
    await updateMeetingStatus(input.meetingPath, "processing")

    const originalVideoPath = join(input.meetingPath, "media", "original.mp4")
    const audioPath = join(input.meetingPath, "media", "audio.wav")
    await input.runCommand(buildExtractAudioCommand(originalVideoPath, audioPath))

    const transcript = await input.transcriptionProvider.transcribe(audioPath)
    await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify(transcript, null, 2))

    const social = await input.socialAnalysisProvider.analyzeClip(join(input.meetingPath, "media", "original.mp4"))
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify(social, null, 2))

    const timeline = synthesizeTimeline({ transcript: transcript.segments, socialSignals: social.signals })
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify(timeline, null, 2))

    const notes = await input.llmProvider.complete(JSON.stringify(timeline))
    await Bun.write(join(analysisPath, "notes.md"), notes.text)

    await updateMeetingStatus(input.meetingPath, "processed")
  } catch (error) {
    await updateMeetingStatus(input.meetingPath, "failed")
    throw error
  }
}

async function updateMeetingStatus(meetingRootPath: string, status: "processing" | "processed" | "failed"): Promise<void> {
  const meetingPath = join(meetingRootPath, "meeting.json")
  const meeting = await Bun.file(meetingPath).json()
  await Bun.write(meetingPath, JSON.stringify({ ...meeting, status, updatedAt: new Date().toISOString() }, null, 2))
}
