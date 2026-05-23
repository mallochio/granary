import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { RawSocialSignal } from "../domain/social-signal"

export async function hashClipFile(clipPath: string): Promise<string> {
  const file = Bun.file(clipPath)
  const hasher = new Bun.CryptoHasher("sha256")
  hasher.update(await file.arrayBuffer())
  return hasher.digest("hex")
}

export async function analyzeClipWithCache(input: {
  clipPath: string
  cacheDir: string
  analyze: () => Promise<{ signals: RawSocialSignal[]; requestId?: string }>
}): Promise<{ signals: RawSocialSignal[]; requestId?: string; cached: boolean }> {
  await mkdir(input.cacheDir, { recursive: true })

  if (!(await Bun.file(input.clipPath).exists())) {
    const response = await input.analyze()
    return { ...response, cached: false }
  }

  const hash = await hashClipFile(input.clipPath)
  const cachePath = join(input.cacheDir, `${hash}.json`)

  try {
    const cached = await Bun.file(cachePath).json() as { signals: RawSocialSignal[]; requestId?: string }
    return { ...cached, cached: true }
  } catch {
    const response = await input.analyze()
    await Bun.write(cachePath, JSON.stringify(response))
    return { ...response, cached: false }
  }
}
