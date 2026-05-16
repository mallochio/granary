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
      readFile(path: string): Promise<any>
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

    const raw = await response.json()
    
    // Map from the anticipated Inter-1 structure to our normalized timeline format
    return {
      signals: (raw.signals ?? []).map((signal: any) => ({
        signal: signal.signal,
        startMs: signal.timestamp_start_ms ?? (signal.start * 1000), // Handle either ms or s
        endMs: signal.timestamp_end_ms ?? (signal.end * 1000),
        probability: signal.probability,
        rationale: signal.rationale,
        modality: signal.modality,
      })),
      quality: raw.quality,
      raw
    }
  }
}
