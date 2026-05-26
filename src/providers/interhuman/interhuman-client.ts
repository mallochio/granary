import type { SocialAnalysisResult } from "../../extension-api/extension-registry"

const DEFAULT_ENDPOINT = "https://api.interhuman.ai/v1/upload/analyze"
const CONVERSATION_QUALITY_INCLUDES = ["conversation_quality_overall", "conversation_quality_timeline"] as const

type InterhumanProbability = "low" | "medium" | "high" | number

type InterhumanConversationQualityValues = {
  quality_index?: number
  authority?: number
  clarity?: number
  energy?: number
  learning?: number
  rapport?: number
}

type InterhumanResponse = {
  signals?: Array<{
    type?: string
    start?: number
    end?: number
    probability?: InterhumanProbability
    rationale?: string
  }>
  engagement_state?: Array<{
    start?: number
    end?: number
    state?: "engaged" | "neutral" | "disengaged"
  }>
  conversation_quality?: {
    overall?: InterhumanConversationQualityValues
    timeline?: Array<{
      start?: number
      end?: number
      values?: InterhumanConversationQualityValues
    }>
  }
}

export type NormalizedInterhumanResult = SocialAnalysisResult

export class InterhumanClient {
  constructor(
    private readonly options: {
      apiKey: string
      fetch: typeof fetch
      readFile(path: string): Promise<Blob>
      endpoint?: string
    },
  ) {}

  async analyzeClip(path: string): Promise<NormalizedInterhumanResult> {
    const body = new FormData()
    body.append("file", await this.options.readFile(path), "clip.mp4")
    for (const include of CONVERSATION_QUALITY_INCLUDES) body.append("include[]", include)

    const url = this.options.endpoint ?? DEFAULT_ENDPOINT

    const response = await this.options.fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${this.options.apiKey}` },
      body,
    })

    if (!response.ok) {
      throw new Error(`Interhuman API error: ${response.status} ${await response.text()}`)
    }

    const raw = (await response.json()) as InterhumanResponse
    const requestId = response.headers.get("X-Correlation-ID") ?? undefined

    return {
      signals: [
        ...normalizeSignals(raw.signals),
        ...normalizeEngagementStates(raw.engagement_state),
      ],
      quality: normalizeQuality(raw.conversation_quality),
      requestId,
      raw,
    }
  }
}

function normalizeSignals(signals: InterhumanResponse["signals"] = []) {
  return signals.flatMap((signal) => {
    const startMs = toMilliseconds(signal.start)
    const endMs = toMilliseconds(signal.end)
    if (typeof startMs !== "number" || typeof endMs !== "number" || !signal.type) return []
    return [{
      signal: signal.type,
      startMs,
      endMs,
      probability: signal.probability,
      rationale: signal.rationale,
    }]
  })
}

function normalizeEngagementStates(engagementStates: InterhumanResponse["engagement_state"] = []) {
  return engagementStates.flatMap((entry) => {
    const startMs = toMilliseconds(entry.start)
    const endMs = toMilliseconds(entry.end)
    if (typeof startMs !== "number" || typeof endMs !== "number" || !entry.state) return []
    return [{
      signal: entry.state,
      startMs,
      endMs,
      probability: undefined,
      rationale: undefined,
      modality: "multimodal" as const,
    }]
  })
}

function normalizeQuality(conversationQuality?: InterhumanResponse["conversation_quality"]) {
  if (!conversationQuality?.overall && !conversationQuality?.timeline?.length) return undefined

  const dimensions = conversationQuality.overall
    ? {
        authority: conversationQuality.overall.authority,
        clarity: conversationQuality.overall.clarity,
        energy: conversationQuality.overall.energy,
        learning: conversationQuality.overall.learning,
        rapport: conversationQuality.overall.rapport,
      }
    : undefined

  return {
    score: conversationQuality.overall?.quality_index,
    dimensions: compactNumbers(dimensions),
    timeline: (conversationQuality.timeline ?? []).flatMap((entry) => {
      const startMs = toMilliseconds(entry.start)
      const endMs = toMilliseconds(entry.end)
      const values = compactNumbers(entry.values)
      if (typeof startMs !== "number" || typeof endMs !== "number" || Object.keys(values).length === 0) return []
      return [{ startMs, endMs, values }]
    }),
  }
}

function compactNumbers(values?: Record<string, number | undefined>) {
  return Object.fromEntries(Object.entries(values ?? {}).filter(([, value]) => typeof value === "number")) as Record<string, number>
}

function toMilliseconds(value?: number) {
  return typeof value === "number" ? Math.round(value * 1000) : undefined
}
