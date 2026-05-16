# Autoresearch: Memory Indexing

## Objective
Implement Memory Indexing logic to extract documents from meeting artifacts (transcript segments, notes sections) and store them in the `MeetingMemoryStore`. Add this stage to `processMeeting`.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/memory/index-meeting-memory.ts` & `.test.ts`
- `apps/tui/src/pipeline/process-meeting.ts` & `.test.ts`
- `apps/tui/src/cli/build-runtime.ts`

## Constraints
- TDD Workflow. Write tests first, watch fail, implement, watch pass.
- Extract simple `MemoryDocument` objects from the transcript segments (e.g. `kind: "transcript_segment"`) and notes (e.g. `kind: "note_section"`, split by headers if possible, or just the whole note as `meeting_summary` for now).
- Integrate it into `processMeeting` gracefully.
