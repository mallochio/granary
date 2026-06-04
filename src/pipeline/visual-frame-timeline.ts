import type { MeetingTimeline, VisualFrameTimelineEvent } from "../domain/timeline"
import type { VisualFramesManifest } from "../domain/visual-frame"

export function manifestToTimelineEvents(manifest: VisualFramesManifest | undefined): VisualFrameTimelineEvent[] {
  if (!manifest) return []
  return manifest.frames.map((frame) => ({
    id: `visual_${frame.id}`,
    type: "visual_frame" as const,
    startMs: frame.startMs,
    frameId: frame.id,
    framePath: frame.path,
    caption: frame.caption,
    trigger: frame.trigger,
  }))
}

export function mergeVisualFramesIntoTimeline(
  timeline: MeetingTimeline,
  manifest: VisualFramesManifest | undefined,
  timelineEvents?: VisualFrameTimelineEvent[],
): MeetingTimeline {
  const speechEvents = timeline.events.filter((event) => event.type !== "visual_frame")
  const frameEvents = timelineEvents ?? manifestToTimelineEvents(manifest)
  if (frameEvents.length === 0) return timeline

  return {
    ...timeline,
    events: [...speechEvents, ...frameEvents].sort((a, b) => a.startMs - b.startMs),
  }
}
