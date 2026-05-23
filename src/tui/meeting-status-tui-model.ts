import type { MeetingIndex } from "../storage/file-meeting-store"
import type { TuiModel } from "./open-tui-app"

export function createMeetingStatusTuiModel(input: {
  meeting: MeetingIndex
}): TuiModel {
  return {
    title: input.meeting.title,
    panes: [
      {
        title: "Status",
        lines: [
          `status: ${input.meeting.status}`,
          `Run: granary process ${input.meeting.id} --demo`,
        ],
      },
    ],
  }
}
