import type { PresentationSegment } from "./presentation"

export type PresentationDeckSlide = {
  slideIndex: number
  frameId: string
  path: string
  startMs: number
  phash: string
}

export type PresentationDeckSegment = {
  segmentId: string
  startMs: number
  endMs: number
  slides: PresentationDeckSlide[]
}

export type PresentationDeck = {
  meetingId: string
  builtAt: string
  segments: PresentationDeckSegment[]
}

export type PresentationSegmentsFile = {
  meetingId: string
  segments: PresentationSegment[]
}
