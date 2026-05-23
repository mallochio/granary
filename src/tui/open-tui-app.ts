export type TuiModel = { title: string; panes: Array<{ title: string; lines: string[] }> }

export function createTuiModel(input: {
  meetings: Array<{ id: string; title: string; status: string }>
  selectedIndex?: number
}): TuiModel {
  const selected = input.selectedIndex ?? 0
  return {
    title: "Granary",
    panes: [
      {
        title: "Meetings",
        lines: input.meetings.map((meeting, index) =>
          `${index === selected ? ">" : " "} ${meeting.title} ${meeting.status}`,
        ),
      },
      {
        title: "Shortcuts",
        lines: ["j/k select  enter open  q quit"],
      },
    ],
  }
}
