import SwiftUI

// MARK: - Social Dashboard

/// A comprehensive dashboard showing social signal analysis results for a meeting.
struct SocialDashboard: View {
    let analysis: SocialAnalysisSession
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                Text("Social Dashboard")
                    .font(.system(size: 14, weight: .semibold))
                Spacer()
                StatusBadge(status: analysis.status)
                Spacer()
                Button { dismiss() } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 14))
                        .foregroundStyle(.tertiary)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(.ultraThinMaterial)

            Divider()

            ScrollView {
                VStack(spacing: 16) {
                    // Per-Speaker Sections
                    ForEach(analysis.speakerAnalyses) { speaker in
                        SpeakerAnalysisCard(analysis: speaker)
                    }

                    // Conversation Quality
                    if let quality = analysis.conversationQuality {
                        ConversationQualityCard(quality: quality)
                    }

                    // Engagement Timeline
                    if !analysis.speakerAnalyses.isEmpty {
                        EngagementTimelineCard(analyses: analysis.speakerAnalyses)
                    }

                    // Summary Stats
                    SummaryStatsCard(analysis: analysis)
                }
                .padding(16)
            }
        }
        .frame(minWidth: 360, idealWidth: 420, minHeight: 400, idealHeight: 500)
    }
}

// MARK: - Speaker Analysis Card

private struct SpeakerAnalysisCard: View {
    let analysis: SpeakerSocialAnalysis

    private var signalsByType: [String: [InterhumanSignal]] {
        Dictionary(grouping: analysis.signals, by: \.type)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(analysis.speakerKey.replacingOccurrences(of: "_", with: " ").capitalized)
                    .font(.system(size: 13, weight: .semibold))
                Spacer()
                Text("\(Int(analysis.clipEndTime - analysis.clipStartTime))s")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(.tertiary)
            }

            // Top Signals
            if !analysis.signals.isEmpty {
                VStack(alignment: .leading, spacing: 3) {
                    ForEach(topSignals, id: \.type) { item in
                        HStack(spacing: 6) {
                            Circle()
                                .fill(colorForSignal(item.type))
                                .frame(width: 5, height: 5)
                            Text(item.type)
                                .font(.system(size: 11))
                            Text("\(item.count)x")
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundStyle(.tertiary)
                            Spacer()
                            Text(item.probability.rawValue)
                                .font(.system(size: 9, weight: .medium, design: .monospaced))
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 4)
                                .padding(.vertical, 1)
                                .background(Color.secondary.opacity(0.1))
                                .clipShape(RoundedRectangle(cornerRadius: 3))
                        }
                    }
                }
            } else {
                Text("No signals detected")
                    .font(.system(size: 11))
                    .foregroundStyle(.tertiary)
            }

            // Engagement States
            if !analysis.engagementStates.isEmpty {
                Divider()
                HStack(spacing: 2) {
                    ForEach(Array(analysis.engagementStates.enumerated()), id: \.offset) { _, state in
                        Rectangle()
                            .fill(engagementColor(state.state))
                            .frame(height: 4)
                            .help("\(state.state.rawValue) (\(Int(state.start))s–\(Int(state.end))s)")
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 2))
            }
        }
        .padding(12)
        .background(Color.primary.opacity(0.03))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private struct TopSignal {
        let type: String
        let count: Int
        let probability: SignalProbability
    }

    private var topSignals: [TopSignal] {
        signalsByType.map { key, value in
            let bestProb = value.map(\.probability).min() ?? .low
            return TopSignal(type: key, count: value.count, probability: bestProb)
        }
        .sorted { $0.count > $1.count }
        .prefix(5)
        .map { $0 }
    }

    private func colorForSignal(_ type: String) -> Color {
        switch type.lowercased() {
        case "agreement", "confidence", "engagement": return .green
        case "confusion", "uncertainty", "hesitation": return .yellow
        case "frustration", "skepticism": return .red
        default: return .gray
        }
    }

    private func engagementColor(_ level: EngagementLevel) -> Color {
        switch level {
        case .engaged: return .green
        case .neutral: return .yellow
        case .disengaged: return .red
        }
    }
}

// MARK: - Conversation Quality Card

private struct ConversationQualityCard: View {
    let quality: ConversationQuality

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Conversation Quality")
                .font(.system(size: 13, weight: .semibold))

            // Quality Index
            HStack {
                Text("Quality Index")
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
                Spacer()
                Text("\(quality.overall.qualityIndex)")
                    .font(.system(size: 20, weight: .bold, design: .monospaced))
                    .foregroundStyle(qualityColor(quality.overall.qualityIndex))
                Text("/100")
                    .font(.system(size: 11))
                    .foregroundStyle(.tertiary)
            }

            Divider()

            // Dimensions
            QualityBar(label: "Energy", value: quality.overall.energy)
            QualityBar(label: "Rapport", value: quality.overall.rapport)
            QualityBar(label: "Clarity", value: quality.overall.clarity)
            QualityBar(label: "Authority", value: quality.overall.authority)
            QualityBar(label: "Learning", value: quality.overall.learning)
        }
        .padding(12)
        .background(Color.primary.opacity(0.03))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private func qualityColor(_ value: Int) -> Color {
        if value >= 70 { return .green }
        if value >= 50 { return .yellow }
        return .red
    }
}

// MARK: - Quality Bar

private struct QualityBar: View {
    let label: String
    let value: Int

    var body: some View {
        HStack(spacing: 8) {
            Text(label)
                .font(.system(size: 10))
                .foregroundStyle(.secondary)
                .frame(width: 60, alignment: .trailing)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 2)
                        .fill(Color.secondary.opacity(0.1))
                    RoundedRectangle(cornerRadius: 2)
                        .fill(barColor)
                        .frame(width: geo.size.width * CGFloat(value) / 100)
                }
            }
            .frame(height: 6)
            Text("\(value)")
                .font(.system(size: 10, design: .monospaced))
                .foregroundStyle(.tertiary)
                .frame(width: 24, alignment: .trailing)
        }
    }

    private var barColor: Color {
        if value >= 70 { return .green }
        if value >= 50 { return .yellow }
        return .red
    }
}

// MARK: - Engagement Timeline Card

private struct EngagementTimelineCard: View {
    let analyses: [SpeakerSocialAnalysis]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Engagement Timeline")
                .font(.system(size: 13, weight: .semibold))

            ForEach(analyses) { analysis in
                HStack(spacing: 8) {
                    Text(analysis.speakerKey.replacingOccurrences(of: "_", with: " ").capitalized)
                        .font(.system(size: 10))
                        .foregroundStyle(.secondary)
                        .frame(width: 70, alignment: .trailing)

                    HStack(spacing: 1) {
                        ForEach(Array(analysis.engagementStates.enumerated()), id: \.offset) { _, state in
                            Rectangle()
                                .fill(engagementColor(state.state))
                                .frame(height: 8)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 2))
                }
            }
        }
        .padding(12)
        .background(Color.primary.opacity(0.03))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private func engagementColor(_ level: EngagementLevel) -> Color {
        switch level {
        case .engaged: return .green
        case .neutral: return .yellow
        case .disengaged: return .red
        }
    }
}

// MARK: - Summary Stats Card

private struct SummaryStatsCard: View {
    let analysis: SocialAnalysisSession

    var body: some View {
        HStack(spacing: 20) {
            StatItem(label: "Speakers", value: "\(analysis.speakerAnalyses.count)")
            StatItem(label: "Clips", value: "\(analysis.totalClipsUploaded)")
            if analysis.failedClips > 0 {
                StatItem(label: "Failed", value: "\(analysis.failedClips)", color: .red)
            }
            StatItem(label: "Signals", value: "\(analysis.allSignals.count)")
        }
        .padding(12)
        .background(Color.primary.opacity(0.03))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }
}

private struct StatItem: View {
    let label: String
    let value: String
    var color: Color = .primary

    var body: some View {
        VStack(spacing: 2) {
            Text(value)
                .font(.system(size: 18, weight: .bold, design: .monospaced))
                .foregroundStyle(color)
            Text(label)
                .font(.system(size: 9))
                .foregroundStyle(.tertiary)
        }
        .frame(maxWidth: .infinity)
    }
}

// MARK: - Status Badge

private struct StatusBadge: View {
    let status: AnalysisCompletionStatus

    var body: some View {
        Text(statusLabel)
            .font(.system(size: 9, weight: .medium, design: .monospaced))
            .foregroundStyle(statusColor)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(statusColor.opacity(0.15))
            .clipShape(RoundedRectangle(cornerRadius: 4))
    }

    private var statusLabel: String {
        switch status {
        case .completed: return "COMPLETE"
        case .partial: return "PARTIAL"
        case .failed: return "FAILED"
        case .cancelled: return "CANCELLED"
        }
    }

    private var statusColor: Color {
        switch status {
        case .completed: return .green
        case .partial: return .yellow
        case .failed: return .red
        case .cancelled: return .gray
        }
    }
}
