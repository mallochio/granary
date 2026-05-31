import type { TileTrack } from "./speaker-tile-crop"

export function trackVideoTiles(tileTracks: TileTrack[]): TileTrack[] {
  if (tileTracks.length === 0) return []
  const grouped = groupByTileId(tileTracks)
  return [...grouped.entries()].flatMap(([id, tiles]) => splitLayoutChanges(tiles).map((segment, index) => buildTrack(`${id}_${index + 1}`, segment)))
}

export function rectangleIoU(a: TileTrack["rect"], b: TileTrack["rect"]): number {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top)
  const areaA = a.width * a.height
  const areaB = b.width * b.height
  return intersection / (areaA + areaB - intersection)
}

function buildTrack(id: string, tiles: TileTrack[]): TileTrack {
  const sorted = tiles.toSorted((a, b) => a.startMs - b.startMs)
    return roundTile({
      ...sorted[0],
      id,
      startMs: sorted[0].startMs,
      endMs: sorted.at(-1)?.endMs ?? sorted[0].endMs,
      rect: averageRect(sorted),
      confidence: averageConfidence(sorted) * layoutStability(sorted),
      sampledFrameCount: sorted[0].sampledFrameCount,
    })
}

function groupByTileId(tiles: TileTrack[]): Map<string, TileTrack[]> {
  const groups = new Map<string, TileTrack[]>()
  for (const tile of tiles) {
    const existing = groups.get(tile.id) ?? []
    existing.push(tile)
    groups.set(tile.id, existing)
  }
  return groups
}

function splitLayoutChanges(tiles: TileTrack[]): TileTrack[][] {
  const sorted = tiles.toSorted((a, b) => a.startMs - b.startMs)
  const segments: TileTrack[][] = []
  for (const tile of sorted) {
    const current = segments.at(-1)
    const previous = current?.at(-1)
    if (!current || (previous && rectangleIoU(previous.rect, tile.rect) < 0.9)) {
      segments.push([tile])
      continue
    }
    current.push(tile)
  }
  return segments
}

function roundTile(tile: TileTrack): TileTrack {
  return {
    ...tile,
    rect: {
      x: Math.round(tile.rect.x),
      y: Math.round(tile.rect.y),
      width: Math.round(tile.rect.width),
      height: Math.round(tile.rect.height),
    },
  }
}

function averageRect(tiles: TileTrack[]): TileTrack["rect"] {
  const totals = tiles.reduce((sum, tile) => ({
    x: sum.x + tile.rect.x,
    y: sum.y + tile.rect.y,
    width: sum.width + tile.rect.width,
    height: sum.height + tile.rect.height,
  }), { x: 0, y: 0, width: 0, height: 0 })
  return {
    x: totals.x / tiles.length,
    y: totals.y / tiles.length,
    width: totals.width / tiles.length,
    height: totals.height / tiles.length,
  }
}

function averageConfidence(tiles: TileTrack[]): number {
  return tiles.reduce((sum, tile) => sum + tile.confidence, 0) / tiles.length
}

function layoutStability(tiles: TileTrack[]): number {
  if (tiles.length < 2) return 0.7
  const ious = tiles.slice(1).map((tile) => rectangleIoU(tiles[0].rect, tile.rect))
  return ious.every((score) => score >= 0.9) ? 1 : 0.6
}
