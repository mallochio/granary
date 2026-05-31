import { appendFile, stat } from "node:fs/promises"
import { join } from "node:path"

import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { SocialAnalysisProvider, SocialAnalysisResult } from "../extension-api/extension-registry"
import { remapClipSignalsToMeeting } from "./remap-social-signals"
import type { SpeakerVideoClipPlan } from "./segment-speaker-video"
import { analyzeClipWithCache } from "./social-clip-cache"
import type { CropPlan } from "./speaker-tile-crop"

const DEFAULT_MAX_BYTES = 100 * 1024 * 1024

export async function analyzeSocialClips(input: {
  clips: SpeakerVideoClipPlan[]
  clipsPath: string
  originalMediaPath: string
  rawSocialPath: string
  socialProvider: SocialAnalysisProvider
  runCommand(command: string[]): Promise<void>
  buildSpeakerClipCommand: (clip: {
    inputPath: string
    outputPath: string
    startMs: number
    endMs: number
    crop?: { x: number; y: number; width: number; height: number }
  }) => string[]
  cropPlans?: CropPlan[]
  maxParallelUploads?: number
  maxClipBytes?: number
  cacheDir?: string
  logStage(stage: string, status: "started" | "completed" | "failed", details?: Record<string, unknown>): Promise<void>
}): Promise<{ signals: NormalizedSocialSignal[]; partial: boolean; failedClipIds: string[] }> {
  const signals: NormalizedSocialSignal[] = []
  const failedClipIds: string[] = []
  const maxParallel = input.maxParallelUploads ?? 2
  const maxBytes = input.maxClipBytes ?? DEFAULT_MAX_BYTES
  const cropPlansByClipId = new Map((input.cropPlans ?? []).map((plan) => [plan.clipId, plan]))
  const rawRecords: Array<string | undefined> = []

  let index = 0
  async function worker() {
    while (index < input.clips.length) {
      const clipIndex = index++
      const clip = input.clips[clipIndex]
      const outputPath = join(input.clipsPath, `${clip.id}.mp4`)

      await input.runCommand(input.buildSpeakerClipCommand({
        inputPath: input.originalMediaPath,
        outputPath,
        startMs: clip.sourceStartMs,
        endMs: clip.sourceEndMs,
        crop: cropPlansByClipId.get(clip.id)?.mode === "crop" ? cropPlansByClipId.get(clip.id)?.rect : undefined,
      }))

      await input.logStage("analyzing_social", "started", { clipId: clip.id })
      try {
        const clipStat = await stat(outputPath).catch(() => null)
        if (clipStat && clipStat.size > maxBytes) {
          throw new Error(`clip exceeds max upload size (${clipStat.size} > ${maxBytes})`)
        }

        const social = input.cacheDir
          ? (await analyzeClipWithCache({
              clipPath: outputPath,
              cacheDir: input.cacheDir,
              analyze: () => analyzeClipWithRetry(input.socialProvider, outputPath),
            }))
          : await analyzeClipWithRetry(input.socialProvider, outputPath)
        rawRecords[clipIndex] = JSON.stringify({ clipId: clip.id, clipPath: outputPath, response: social })
        signals.push(...remapClipSignalsToMeeting({
          clipId: clip.id,
          speakerId: clip.speakerId,
          sourceStartMs: clip.sourceStartMs,
          signals: social.signals,
        }))
        await input.logStage("analyzing_social", "completed", { clipId: clip.id, signalCount: social.signals.length })
      } catch (error) {
        failedClipIds.push(clip.id)
        const errorMessage = error instanceof Error ? error.message : String(error)
        await input.logStage("analyzing_social", "failed", { clipId: clip.id, error: errorMessage })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(maxParallel, input.clips.length) }, () => worker()))
  const rawText = rawRecords.filter((record) => record !== undefined).join("\n")
  if (rawText) await appendFile(input.rawSocialPath, `${rawText}\n`)
  return { signals, partial: failedClipIds.length > 0, failedClipIds }
}

async function analyzeClipWithRetry(
  provider: SocialAnalysisProvider,
  clipPath: string,
  retries = 3,
): Promise<SocialAnalysisResult> {
  let lastError: unknown
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await provider.analyzeClip(clipPath)
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : String(error)
      const retryable = /429|5\d\d|timeout/i.test(message)
      if (!retryable || attempt === retries - 1) break
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
    }
  }
  throw lastError
}
