import { basename, join } from "node:path"

/** 64-bit average hash as 16-char hex (8×8 grayscale via ffmpeg). */
export async function computeAverageHashHex(input: {
  imagePath: string
  runCommand(command: string[]): Promise<void>
  workDir: string
}): Promise<string> {
  const rawPath = join(input.workDir, `ahash_${basename(input.imagePath)}.raw`)
  await input.runCommand([
    "ffmpeg",
    "-y",
    "-i",
    input.imagePath,
    "-vf",
    "scale=8:8,format=gray",
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    rawPath,
  ])

  const bytes = new Uint8Array(await Bun.file(rawPath).arrayBuffer())
  if (bytes.length < 64) {
    return "0".repeat(16)
  }

  let sum = 0
  for (let index = 0; index < 64; index++) {
    sum += bytes[index]
  }
  const average = sum / 64

  let hash = 0n
  for (let index = 0; index < 64; index++) {
    if (bytes[index] >= average) {
      hash |= 1n << BigInt(index)
    }
  }

  return hash.toString(16).padStart(16, "0")
}

export function hammingDistanceHex(a: string, b: string): number {
  const left = BigInt(`0x${a}`)
  const right = BigInt(`0x${b}`)
  let xor = left ^ right
  let distance = 0
  while (xor > 0n) {
    distance += Number(xor & 1n)
    xor >>= 1n
  }
  return distance
}

export function areSimilarHashes(a: string, b: string, maxDistance: number): boolean {
  return hammingDistanceHex(a, b) <= maxDistance
}
