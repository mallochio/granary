import type { SpeakerTranscript } from "../domain/transcript"
import type { FfprobeRunner } from "../utils/ffprobe-runner"
import { detectStaticGalleryTiles, type TileTrack } from "./speaker-tile-crop"

export async function detectVideoTiles(input: {
  videoPath: string
  transcript: SpeakerTranscript
  ffprobe: FfprobeRunner
  cropPaddingPx: number
}): Promise<TileTrack[]> {
  const media = await input.ffprobe(input.videoPath).catch(() => null)
  if (!media?.width || !media.height || !media.durationMs) return []
  return detectStaticGalleryTiles({
    width: media.width,
    height: media.height,
    durationMs: media.durationMs,
    speakerCount: input.transcript.speakers.length,
    paddingPx: input.cropPaddingPx,
  })
}
