import type { GranaryExtension } from "../extension-api/extension-registry"
import demoExtension from "./demo"
import interhumanExtension, { createInterhumanExtension } from "./interhuman"

export function createBuiltInExtensions(input: {
  interhumanApiKey?: string
  fetch?: typeof fetch
  readFile?: (path: string) => Promise<Blob>
} = {}): GranaryExtension[] {
  return [
    demoExtension,
    input.interhumanApiKey && input.fetch && input.readFile
      ? createInterhumanExtension({ apiKey: input.interhumanApiKey, fetch: input.fetch, readFile: input.readFile })
      : interhumanExtension,
  ]
}

export const builtInExtensions: GranaryExtension[] = createBuiltInExtensions()
