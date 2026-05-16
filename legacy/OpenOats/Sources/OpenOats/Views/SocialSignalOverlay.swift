import SwiftUI

// MARK: - Social Signal Overlay

/// Overlays social signal indicators onto transcript utterances.
/// Signals are time-mapped to the nearest utterance based on meeting timestamps.
struct SocialSignalOverlay: View {
    let signals: [AnnotatedSignal]
    let utteranceTimestamp: Date
    let meetingStartDate: Date

    /// Time window (seconds) around the utterance to match signals.
    private let matchWindow: TimeInterval = 5.0

    private var matchingSignals: [AnnotatedSignal] {
        let utteranceTime = utteranceTimestamp.timeIntervalSince(meetingStartDate)
        return signals.filter { signal in
            abs(signal.startTime - utteranceTime) < matchWindow
                || (signal.startTime <= utteranceTime && signal.endTime >= utteranceTime)
        }
    }

    var body: some View {
        let matched = matchingSignals
        if !matched.isEmpty {
            HStack(spacing: 4) {
                ForEach(matched) { signal in
                    SignalDot(signal: signal)
                }
            }
        }
    }
}

// MARK: - Signal Dot

/// A small colored indicator representing a detected social signal.
struct SignalDot: View {
    let signal: AnnotatedSignal

    var body: some View {
        Circle()
            .fill(signalColor)
            .frame(width: 6, height: 6)
            .overlay(
                Circle().stroke(Color.primary.opacity(0.2), lineWidth: 0.5)
            )
            .help("\(signal.type.capitalized) (\(signal.probability.rawValue)) — \(signal.rationale)")
    }

    private var signalColor: Color {
        switch signal.type.lowercased() {
        case "agreement", "confidence", "engagement":
            return .green
        case "confusion", "uncertainty", "hesitation":
            return .yellow
        case "frustration", "skepticism":
            return .red
        default:
            return .gray
        }
    }
}

// MARK: - Speaker Signal Summary

/// A compact summary of signals for a single speaker.
struct SpeakerSignalSummary: View {
    let speakerKey: String
    let signals: [InterhumanSignal]

    private var signalsByType: [String: [InterhumanSignal]] {
        Dictionary(grouping: signals, by: \.type)
    }

    private var topSignals: [(type: String, count: Int, probability: SignalProbability)] {
        signalsByType.map { key, value in
            let bestProbability = value.map(\.probability).min() ?? .low
            return (type: key, count: value.count, probability: bestProbability)
        }
        .sorted { $0.count > $1.count }
        .prefix(5)
        .map { $0 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(speakerKey.replacingOccurrences(of: "_", with: " ").capitalized)
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(.secondary)

            ForEach(topSignals, id: \.type) { item in
                HStack(spacing: 6) {
                    Circle()
                        .fill(colorForSignal(item.type))
                        .frame(width: 6, height: 6)
                    Text(item.type)
                        .font(.system(size: 11))
                        .foregroundStyle(.primary)
                    Text("(\(item.probability.rawValue), \(item.count)x)")
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(.tertiary)
                }
            }
        }
    }

    private func colorForSignal(_ type: String) -> Color {
        switch type.lowercased() {
        case "agreement", "confidence", "engagement": return .green
        case "confusion", "uncertainty", "hesitation": return .yellow
        case "frustration", "skepticism": return .red
        default: return .gray
        }
    }
}
