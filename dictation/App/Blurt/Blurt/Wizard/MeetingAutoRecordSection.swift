import BlurtEngine
import SwiftUI

/// "Auto-record meetings", in Settings › General: a switch, off until the user
/// turns it on. On, a recording starts when a meeting app takes the
/// microphone, or a browser has both held it and played audio for half a
/// minute, and stops soon after it lets go (`MeetingAutoRecord`). The stop half needs no switch: a recording started
/// by hand during a meeting ends with it either way.
struct MeetingAutoRecordSection: View {
  var model: TranscriptsModel
  @AppStorage(setting: .meetingAutoRecord)
  private var isOn: Bool
  // Granary: the backstop for a recording nobody stopped.
  @AppStorage(MaximumRecordingLength.defaultsKey)
  private var maximumHours = MaximumRecordingLength.defaultHours

  var body: some View {
    Section {
      SettingLabel(
        title: UITestIdentifiers.autoRecordTitle,
        systemImage: "video",
        subtitle: "Record your voice and the audio from your Mac."
      )
      .toggle(isOn: $isOn)
      .accessibilityIdentifier(UITestIdentifiers.autoRecordToggle)
      .onChange(of: isOn) { _, isOn in model.setAutoRecordMeetings(isOn) }
      PickerSettingRow(
        title: "Maximum length",
        systemImage: "timer",
        accessibilityID: "granary-maximum-recording-length",
        subtitle: "Stop a recording that runs this long, even if the room is never quiet.",
        selection: $maximumHours
      ) {
        ForEach(MaximumRecordingLength.choices, id: \.self) { hours in
          Text(hours == 1 ? "1 hour" : "\(hours) hours").tag(hours)
        }
      }
      .onChange(of: maximumHours) { _, hours in
        model.maximumRecordingLength = MaximumRecordingLength.duration(hours: hours)
      }
    } header: {
      Text("Meetings")
    } footer: {
      // The when, below the row as the Microphone section's fallback note is,
      // so the subtitle stays one line.
      // Says the browser half plainly: a tab can't be told apart from
      // outside, so any page with two-way audio that long counts (#345).
      Text(
        "Recording starts when a meeting app uses the microphone or when a browser uses the microphone "
          + "and plays audio for 30 seconds. Any recording stops after 15 minutes without speech, or at its maximum "
          + "length. Check the menu bar to see when Granary is recording."
      )
    }
  }
}
