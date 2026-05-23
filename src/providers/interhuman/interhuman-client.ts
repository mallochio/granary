export type NormalizedInterhumanResult = {
  signals: Array<{ 
    signal: string
    startMs: number
    endMs: number
    probability: "low" | "medium" | "high" | number
    rationale?: string
    modality?: "audio" | "video" | "text" | "multimodal" 
  }>
  quality?: {
    score?: number
    dimensions?: Record<string, number>
  }
  raw?: unknown
}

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
    
    // Fallback to our best-guess of the Interhuman v1 social intelligence endpoint
    const url = this.options.endpoint ?? "https://api.interhuman.ai/v1/signals"
    
    const response = await this.options.fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${this.options.apiKey}` },
      body,
    })

    if (!response.ok) {
      throw new Error(`Interhuman API error: ${response.status} ${await response.text()}`)
    }

    const raw = (await response.json()) as {
      signals?: Array<{
        signal?: string
        timestamp_start_ms?: number
        timestamp_end_ms?: number
        start?: number
        end?: number
        probability?: NormalizedInterhumanResult["signals"][number]["probability"]
        rationale?: string
        modality?: NormalizedInterhumanResult["signals"][number]["modality"]
      }>
      quality?: NormalizedInterhumanResult["quality"]
    }

    // Map upload-analysis social signals to our normalized timeline format.
    return {
      signals: (raw.signals ?? []).flatMap((signal) => {
        const startMs = signal.timestamp_start_ms ?? (typeof signal.start === "number" ? signal.start * 1000 : undefined)
        const endMs = signal.timestamp_end_ms ?? (typeof signal.end === "number" ? signal.end * 1000 : undefined)
        if (typeof startMs !== "number" || typeof endMs !== "number" || !signal.signal) return []
        return [{
          signal: signal.signal,
          startMs,
          endMs,
          probability: signal.probability,
          rationale: signal.rationale,
          modality: signal.modality,
        }]
      }),
      quality: raw.quality,
      raw
    }
  }
}
