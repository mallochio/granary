import { appendFile, mkdir, rm } from "node:fs/promises"
import { join } from "node:path"

import { buildExtractAudioCommand, buildSpeakerClipCommand } from "../utils/ffmpeg"
import { remapClipSignalsToMeeting } from "./remap-social-signals"
import { planSpeakerVideoClips } from "./segment-speaker-video"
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

  let currentStage = "importing"

  try {
    currentStage = "processing"
    await updateMeetingStatus(input.meetingPath, "processing")

    currentStage = "extracting_audio"
    const originalVideoPath = join(input.meetingPath, "media", "original.mp4")
    const audioPath = join(input.meetingPath, "media", "audio.wav")
    await input.runCommand(buildExtractAudioCommand(originalVideoPath, audioPath))

    currentStage = "transcribing"
    const transcript = await input.transcriptionProvider.transcribe(audioPath)
    await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify(transcript, null, 2))

    currentStage = "segmenting_video"
    const clipsPath = join(analysisPath, "clips")
    const rawSocialPath = join(analysisPath, "interhuman.raw.jsonl")
    await mkdir(clipsPath, { recursive: true })
    await rm(rawSocialPath, { force: true })
    const clips = planSpeakerVideoClips(transcript.segments, { mergeGapMs: 1_000, paddingMs: 2_000, minDurationMs: 1_000 })
    const signals: SocialSignal[] = []
    for (const clip of clips) {
      const outputPath = join(clipsPath, `${clip.id}.mp4`)
      await input.runCommand(buildSpeakerClipCommand({ inputPath: originalVideoPath, outputPath, startMs: clip.sourceStartMs, endMs: clip.sourceEndMs }))

      currentStage = "analyzing_social"
      const social = await input.socialAnalysisProvider.analyzeClip(outputPath)
      await appendFile(rawSocialPath, `${JSON.stringify({ clipId: clip.id, clipPath: outputPath, response: social })}\n`)
      signals.push(...remapClipSignalsToMeeting({
        clipId: clip.id,
        speakerId: clip.speakerId,
        sourceStartMs: clip.sourceStartMs,
        signals: social.signals,
      }))
    }
    const social = { signals }
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify(social, null, 2))

    currentStage = "synthesizing_timeline"
    const timeline = synthesizeTimeline({ transcript: transcript.segments, socialSignals: social.signals })
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify(timeline, null, 2))

    currentStage = "generating_notes"
    const notes = await input.llmProvider.complete(JSON.stringify(timeline))
    await Bun.write(join(analysisPath, "notes.md"), notes.text)

    await updateMeetingStatus(input.meetingPath, "processed")
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    await updateMeetingStatus(input.meetingPath, "failed", { message: errorMessage, stage: currentStage })
    throw error
  }
}

async function updateMeetingStatus(meetingRootPath: string, status: "processing" | "processed" | "failed", lastError?: { message: string; stage: string }): Promise<void> {
  const meetingPath = join(meetingRootPath, "meeting.json")
  const meeting = await Bun.file(meetingPath).json()
  const update: Record<string, unknown> = { ...meeting, status, updatedAt: new Date().toISOString() }
  if (lastError) {
    update.lastError = lastError
  }
  await Bun.write(meetingPath, JSON.stringify(update, null, 2))
}
