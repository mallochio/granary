export type NormalizedInterhumanResult = {
  signals: Array<{ signal: string; startMs: number; endMs: number; probability: string; rationale?: string }>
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
    const request = new Request(this.options.endpoint ?? "https://api.interhuman.ai/v1/upload/analyze", {
      method: "POST",
      headers: { authorization: `Bearer ${this.options.apiKey}` },
      body,
    })
    const response = await this.options.fetch(request)
    const json = (await response.json()) as { signals?: Array<{ signal: string; start: number; end: number; probability: string; rationale?: string }> }
    return {
      signals: (json.signals ?? []).map((signal) => ({
        signal: signal.signal,
        startMs: signal.start * 1000,
        endMs: signal.end * 1000,
        probability: signal.probability,
        rationale: signal.rationale,
      })),
    }
  }
}
