#!/usr/bin/env bun
/**
 * Seeds GRANARY_HOME with one demo meeting (processed) for manual TUI smoke.
 * Usage: GRANARY_HOME=/tmp/granary-tui-demo bun scripts/tui-demo-fixture.ts
 */
import { Database } from "bun:sqlite"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"

const granaryHome = process.env.GRANARY_HOME ?? join(process.env.HOME ?? "/tmp", ".granary", "tui-demo")
const meetingId = "demo-meeting-001"

await mkdir(join(granaryHome, "meetings", meetingId, "analysis"), { recursive: true })

await Bun.write(
  join(granaryHome, "meetings", meetingId, "meeting.json"),
  JSON.stringify({
    id: meetingId,
    title: "TUI Demo Meeting",
    status: "processed",
    sourceMediaPath: "demo.mp4",
    localPath: join(granaryHome, "meetings", meetingId),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    speakers: [{ id: "speaker_a", label: "Alex", source: "diarization" }],
  }),
)

await Bun.write(
  join(granaryHome, "meetings", meetingId, "analysis", "notes.md"),
  "# TUI Demo\n\n- Discussed **roadmap** delay\n- Action: ship menubar polish",
)

await Bun.write(
  join(granaryHome, "meetings", meetingId, "analysis", "transcript.normalized.json"),
  JSON.stringify({
    speakers: [{ id: "speaker_a", label: "Alex" }],
    segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 5000, text: "We delayed the Q3 roadmap by two weeks." }],
  }),
)

await Bun.write(
  join(granaryHome, "meetings", meetingId, "analysis", "timeline.json"),
  JSON.stringify({
    events: [
      {
        id: "e1",
        type: "transcript",
        startMs: 0,
        endMs: 5000,
        speakerId: "speaker_a",
        text: "We delayed the Q3 roadmap by two weeks.",
      },
    ],
  }),
)

const db = new Database(join(granaryHome, "memory.db"))
db.exec(`
  CREATE TABLE IF NOT EXISTS meetings (id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, duration_ms INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS memory_documents (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL, kind TEXT NOT NULL, speaker_id TEXT, start_ms INTEGER, end_ms INTEGER, content TEXT NOT NULL, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(content, document_id UNINDEXED);
`)
db.prepare(
  "INSERT OR REPLACE INTO meetings (id, title, status, duration_ms, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
).run(meetingId, "TUI Demo Meeting", "processed", 5000, new Date().toISOString(), new Date().toISOString())
db.prepare(
  "INSERT OR REPLACE INTO memory_documents (id, meeting_id, kind, content, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
).run(
  "doc-1",
  meetingId,
  "transcript_segment",
  "We delayed the Q3 roadmap launch by two weeks.",
  JSON.stringify({ meetingTitle: "TUI Demo Meeting" }),
  new Date().toISOString(),
)
db.close()

console.log(`Seeded demo meeting ${meetingId} under ${granaryHome}`)
console.log(`Try: GRANARY_HOME=${granaryHome} granary chat --tui`)
