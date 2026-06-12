#!/usr/bin/env bun
/**
 * Compare heuristic-only vs curator-merged frame timestamps against a gold JSON file.
 *
 * Usage:
 *   bun scripts/eval-frame-curation.ts <meeting-path> <gold.json>
 *
 * gold.json shape:
 * { "timestampsMs": [15000, 120000, 300000] }
 */

import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { resolvePresentationConfig } from "../src/config/presentation-config"
import type { PreviewFramesManifest } from "../src/domain/frame-curation"
import type { SpeakerTranscript } from "../src/domain/transcript"
import { curateVisualFrameCandidates } from "../src/pipeline/curate-visual-frame-candidates"
import { mergeFrameCandidates } from "../src/pipeline/merge-frame-candidates"
import { planVisualFrameCandidates } from "../src/pipeline/plan-visual-frame-candidates"
import { createDemoVisionLlmProvider } from "../src/providers/llm/demo-vision-llm-provider"

type GoldFile = { timestampsMs: number[] }

const meetingPath = process.argv[2]
const goldPath = process.argv[3]

if (!meetingPath || !goldPath) {
  console.error("Usage: bun scripts/eval-frame-curation.ts <meeting-path> <gold.json>")
  process.exit(1)
}

const transcript = await Bun.file(join(meetingPath, "analysis", "transcript.normalized.json")).json() as SpeakerTranscript
const previewManifest = await Bun.file(join(meetingPath, "analysis", "frames.preview.manifest.json")).json() as PreviewFramesManifest
const gold = JSON.parse(await readFile(goldPath, "utf8")) as GoldFile
const meetingMeta = await Bun.file(join(meetingPath, "meeting.json")).json() as { id: string; title: string }

const heuristic = planVisualFrameCandidates({ transcript })
const presentationConfig = resolvePresentationConfig({ curator: { enabled: true } })
const curation = await curateVisualFrameCandidates({
  meetingId: meetingMeta.id,
  meetingPath,
  meetingTitle: meetingMeta.title,
  transcript,
  previewManifest,
  heuristicCandidates: heuristic,
  config: presentationConfig,
  visionProvider: createDemoVisionLlmProvider(),
})
const hybrid = mergeFrameCandidates({ heuristic, curation, config: { maxFrames: 20, minGapMs: 5000, longMonologueMs: 30_000, sparseSampleIntervalMs: 90_000 } })

const heuristicMs = heuristic.map((candidate) => candidate.startMs)
const hybridMs = hybrid.map((candidate) => candidate.startMs)

const toleranceMs = 5000

function score(predicted: number[], goldTimestamps: number[]): { recall: number; precision: number } {
  if (goldTimestamps.length === 0) return { recall: 1, precision: predicted.length === 0 ? 1 : 0 }

  let hits = 0
  for (const target of goldTimestamps) {
    if (predicted.some((value) => Math.abs(value - target) <= toleranceMs)) hits++
  }

  let correct = 0
  for (const value of predicted) {
    if (goldTimestamps.some((target) => Math.abs(value - target) <= toleranceMs)) correct++
  }

  return {
    recall: hits / goldTimestamps.length,
    precision: predicted.length ? correct / predicted.length : 0,
  }
}

const heuristicScore = score(heuristicMs, gold.timestampsMs)
const hybridScore = score(hybridMs, gold.timestampsMs)

console.log(JSON.stringify({
  meetingId: meetingMeta.id,
  goldCount: gold.timestampsMs.length,
  heuristic: { count: heuristicMs.length, ...heuristicScore },
  hybrid: { count: hybridMs.length, ...hybridScore },
}, null, 2))
