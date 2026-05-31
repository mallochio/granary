import type { TileTrack } from "./speaker-tile-crop"

export function trackVideoTiles(tileTracks: TileTrack[]): TileTrack[] {
  return tileTracks.map((tile) => ({
    ...tile,
    rect: {
      x: Math.round(tile.rect.x),
      y: Math.round(tile.rect.y),
      width: Math.round(tile.rect.width),
      height: Math.round(tile.rect.height),
    },
  }))
}
