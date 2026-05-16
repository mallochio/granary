import "@opentui/core"

export type TuiModel = { title: string; panes: Array<{ title: string; lines: string[] }> }

export function createTuiModel(input: {
  meetings: Array<{ id: string; title: string; status: string }>
}): TuiModel {
  return {
    title: "Granary",
    panes: [
      {
        title: "Meetings",
        lines: input.meetings.map((meeting, index) => `${index === 0 ? ">" : " "} ${meeting.title} ${meeting.status}`),
      },
    ],
  }
}
