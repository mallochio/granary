import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { ResolvedPresentationConfig } from "../config/presentation-config"
import type { PresentationSegment } from "../domain/presentation"
import type { PresentationDeck, PresentationDeckSegment, PresentationDeckSlide } from "../domain/presentation-deck"
import type { VisualFramesManifest } from "../domain/visual-frame"
import { areSimilarHashes, computeAverageHashHex } from "./image-perceptual-hash"

export async function buildPresentationDeck(input: {
  meetingId: string
  meetingPath: string
  segments: PresentationSegment[]
  frames: VisualFramesManifest
  config: ResolvedPresentationConfig
  runCommand(command: string[]): Promise<void>
}): Promise<PresentationDeck> {
  const workDir = join(input.meetingPath, "analysis", "frame-hash-work")
  await mkdir(workDir, { recursive: true })

  const maxDistance = Math.round((1 - input.config.deck.dedupeThreshold) * 64)
  const deckSegments: PresentationDeckSegment[] = []

  for (const segment of input.segments) {
    const segmentFrames = input.frames.frames
      .filter((frame) => frame.startMs >= segment.startMs && frame.startMs <= segment.endMs)
      .sort((a, b) => a.startMs - b.startMs)

    const slides: PresentationDeckSlide[] = []
    let lastHash: string | undefined

    for (const frame of segmentFrames) {
      if (slides.length >= input.config.deck.maxSlides) break

      const absolutePath = join(input.meetingPath, "analysis", frame.path)
      const phash = await computeAverageHashHex({
        imagePath: absolutePath,
        runCommand: input.runCommand,
        workDir,
      })

      if (lastHash && areSimilarHashes(lastHash, phash, maxDistance)) {
        continue
      }

      slides.push({
        slideIndex: slides.length,
        frameId: frame.id,
        path: frame.path,
        startMs: frame.startMs,
        phash,
      })
      lastHash = phash
    }

    if (slides.length > 0) {
      deckSegments.push({
        segmentId: segment.id,
        startMs: segment.startMs,
        endMs: segment.endMs,
        slides,
      })
    }
  }

  return {
    meetingId: input.meetingId,
    builtAt: new Date().toISOString(),
    segments: deckSegments,
  }
}

export function flattenDeckSlides(deck: PresentationDeck): PresentationDeckSlide[] {
  return deck.segments.flatMap((segment) => segment.slides)
}
