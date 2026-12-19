import AppKit
import BlurtEngine
import SwiftUI

/// The menu shown when the status item is clicked. A *convenience* surface for
/// the Dock app — every item here is also reachable via the Dock icon, ⌘,, or
/// the app menu, so if the macOS notch hides the status item on a crowded menu
/// bar nothing is actually lost. Its main jobs are surfacing the (otherwise
/// invisible) dictation hotkey for discoverability and a one-click way back to
/// the window.
struct MenuBarContent: View {
  let appDelegate: AppDelegate
  @Environment(\.openSettings)
  private var openSettings
  @Environment(\.openWindow)
  private var openWindow
  private var meetings: MeetingsModel { .shared }

  // Observed (as the ready screen does) so the reminder line updates live when
  // the dictation key or its mode changes in Settings (`ObservedKeyBindings`).
  @ObservedKeyBindings private var bindings
  private var triggerKey: TriggerKey? { bindings.dictationKey }
  private var activation: TriggerActivation { bindings.activation }

  var body: some View {
    // A recording of the mic and Mac audio is on — possibly one a meeting
    // started with the window closed: say so, and offer the way out here.
    if let transcripts = appDelegate.coordinator?.transcripts, transcripts.isRecording {
      Text(transcripts.isPaused ? "Recording paused" : "Recording microphone and Mac audio")
      Button("Stop Recording") { transcripts.stopRecording() }
      Divider()
    }

    // Granary: why the last recording stopped on its own, until dismissed.
    if let transcripts = appDelegate.coordinator?.transcripts, let stop = transcripts.automaticStop {
      Button(stop.message) { transcripts.automaticStop = nil }
      Divider()
    }
    // Granary: the calendar meeting under way, to record or skip.
    if let transcripts = appDelegate.coordinator?.transcripts, !transcripts.isRecording,
      let prompt = meetings.calendarPrompt
    {
      Text(prompt.title)
      Button("Record Meeting") { meetings.recordCalendarMeeting(transcripts) }
      Button("Skip") { meetings.skipCalendarMeeting() }
      Divider()
    }
    if !meetings.writingNotes.isEmpty {
      Text("Writing meeting notes…")
      Divider()
    }

    // Disabled informational row: the dictation trigger is an invisible lone
    // modifier, so spell it out here as the menu bar's discoverability anchor.
    if let triggerKey {
      Text("\(activation.label) \(triggerKey.spokenName) to dictate")
    } else {
      // A command, not a disabled instruction: nothing dictates, so the fix
      // is the one thing this row should offer.
      Button("Choose Dictation Key…") {
        NSApp.activate()
        openSettings()
      }
    }

    Divider()

    Button("Open Blurt") {
      // Reuse the shared path so this both surfaces the window and pulls the app
      // frontmost (the menu bar item can be clicked while another app is active).
      appDelegate.surfaceMainWindow()
    }
    Button("Meetings…") {
      NSApp.activate()
      openWindow(id: MeetingsModel.windowID)
    }
    Button("Settings…") {
      NSApp.activate()
      openSettings()
    }
    CheckForUpdatesButton(model: appDelegate.updaterModel, activatesApp: true)

    Divider()

    Button("Quit Blurt") {
      NSApp.terminate(nil)
    }
    .keyboardShortcut("q", modifiers: .command)
  }
}
