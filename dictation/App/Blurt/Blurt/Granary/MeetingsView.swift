import GranaryMeetings
import SwiftUI

/// The Meetings window: every meeting, newest first, or the passages a search
/// finds across all of them; and the chosen meeting's notes and transcript.
struct MeetingsView: View {
  @Bindable var model: MeetingsModel
  @State private var selection: Meeting.ID?

  var body: some View {
    NavigationSplitView {
      sidebar
        .navigationSplitViewColumnWidth(min: 240, ideal: 280)
    } detail: {
      if let meeting = model.meetings.first(where: { $0.id == selection }) {
        MeetingDetailView(model: model, meeting: meeting)
          .id(meeting.id)
      } else {
        ContentUnavailableView(
          model.meetings.isEmpty ? "No Meetings Yet" : "Choose a Meeting",
          systemImage: "person.2.wave.2",
          description: Text(
            model.meetings.isEmpty
              ? "Record a meeting from the menu bar or the main window. Its notes appear here." : "")
        )
      }
    }
    .searchable(text: $model.query, placement: .sidebar, prompt: "Search all meetings")
    .onAppear {
      model.start()
      model.reload()
    }
    .frame(minWidth: 720, minHeight: 460)
  }

  @ViewBuilder private var sidebar: some View {
    if let error = model.speakerIndexError ?? model.setupError {
      Text(error).foregroundStyle(.secondary).padding()
    }
    if model.query.trimmingCharacters(in: .whitespaces).isEmpty {
      List(model.meetings, selection: $selection) { meeting in
        MeetingRow(
          meeting: meeting, isWritingNotes: model.writingNotes.contains(meeting.record.sourceMediaPath ?? meeting.id)
        )
        .tag(meeting.id)
      }
    } else {
      List(model.results, id: \.document.id, selection: $selection) { hit in
        VStack(alignment: .leading, spacing: 2) {
          Text(hit.meetingTitle ?? "Meeting").font(.headline)
          Text(hit.document.content).lineLimit(3).foregroundStyle(.secondary)
        }
        .tag(hit.document.meetingID)
      }
      .overlay {
        if model.results.isEmpty {
          ContentUnavailableView.search(text: model.query)
        }
      }
    }
  }
}

private struct MeetingRow: View {
  let meeting: Meeting
  let isWritingNotes: Bool

  /// The TypeScript wrote fractional seconds (`…T10:00:00.000Z`); the app doesn't.
  static func date(_ text: String) -> Date? {
    (try? Date(text, strategy: .iso8601))
      ?? (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(meeting.record.title).font(.headline).lineLimit(1)
      HStack(spacing: 6) {
        if let date = meeting.record.createdAt.flatMap(Self.date) {
          Text(date, format: .dateTime.day().month().hour().minute())
        }
        if isWritingNotes || meeting.record.status == "processing" {
          Label("Writing notes", systemImage: "hourglass").labelStyle(.titleAndIcon)
        } else if meeting.record.status == "failed" {
          Label("Notes failed", systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange)
        }
      }
      .font(.caption)
      .foregroundStyle(.secondary)
    }
  }
}

private struct MeetingDetailView: View {
  let model: MeetingsModel
  let meeting: Meeting
  @State private var speakerToRename: DiarizedTranscript.Speaker?

  init(model: MeetingsModel, meeting: Meeting) {
    self.model = model
    self.meeting = meeting
  }

  var body: some View {
    let transcript = model.transcript(of: meeting)
    let notes = model.notes(of: meeting)
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        HStack(alignment: .firstTextBaseline) {
          Text(meeting.record.title).font(.title2.bold())
          Spacer()
          MeetingExportMenu(
            library: model.library, meeting: meeting, hasNotes: notes != nil,
            hasTranscript: transcript?.segments.isEmpty == false)
        }
        if let attendees = meeting.record.attendees, !attendees.isEmpty {
          Text(attendees.joined(separator: ", ")).foregroundStyle(.secondary)
        }
        if meeting.record.status == "failed" {
          HStack {
            Label(meeting.record.lastError?.message ?? "Notes failed.", systemImage: "exclamationmark.triangle.fill")
            if !meeting.isReadOnly {
              Button("Try Again") { model.retryNotes(meeting) }
            }
          }
          .foregroundStyle(.orange)
        }
        if let notes {
          NotesText(markdown: notes)
        }
        if let transcript, !transcript.segments.isEmpty {
          DisclosureGroup("Transcript") {
            let labels = transcript.speakerLabels
            VStack(alignment: .leading, spacing: 6) {
              Menu("Rename Speaker", systemImage: "pencil") {
                ForEach(transcript.speakers, id: \.id) { speaker in
                  let duplicate = transcript.speakers.contains { $0.id != speaker.id && $0.label == speaker.label }
                  Button(duplicate ? "\(speaker.label) (\(speaker.id))" : speaker.label) { speakerToRename = speaker }
                }
              }
              ForEach(transcript.segments, id: \.id) { segment in
                Text(
                  "\(MeetingNotes.mmss(segment.startMs))  \(labels[segment.speakerId] ?? segment.speakerId): \(segment.text)"
                )
                .textSelection(.enabled)
              }
            }
          }
        }
        if meeting.isReadOnly {
          Text("From ~/.granary. Granary reads this meeting and never changes it.")
            .font(.caption).foregroundStyle(.secondary)
        }
      }
      .padding(20)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .sheet(item: $speakerToRename) { speaker in
      RenameMeetingSpeakerView(name: speaker.label) { name in
        try model.renameSpeaker(speaker.id, in: meeting, to: name)
      }
    }
  }
}

/// Notes Markdown: headings as headlines, the rest line by line with inline
/// Markdown (bold, links, citations).
private struct NotesText: View {
  let markdown: String

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      ForEach(Array(markdown.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in
        if line.hasPrefix("#") {
          Text(line.drop { $0 == "#" }.trimmingCharacters(in: .whitespaces))
            .font(.headline)
            .padding(.top, 6)
        } else if !line.trimmingCharacters(in: .whitespaces).isEmpty {
          Text(
            (try? AttributedString(markdown: line, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
              ?? AttributedString(line)
          )
          .textSelection(.enabled)
        }
      }
    }
  }
}
