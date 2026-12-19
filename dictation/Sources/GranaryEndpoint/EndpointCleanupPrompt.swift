import BlurtAssemblyAI
public import BlurtEngine

/// The instruction the cleanup model gets. By default it is exactly what Blurt
/// sends AssemblyAI (`CleanupInstruction`): delete disfluencies and change
/// nothing else, in the Fast or Smart wording, followed by the active style's
/// instructions, the continuation rule and the writing-system rule. A prompt the
/// user wrote in Settings replaces the leading instruction only; the style,
/// continuation and script preferences are still appended after it.
public enum EndpointCleanupPrompt {
  /// The instruction Settings shows when the user hasn't written their own.
  public static func defaultText(for mode: RewriteMode) -> String {
    CleanupInstruction.base(for: mode)
  }

  /// Whether `prompt` is a custom one rather than Blurt's default in either
  /// mode, so saving the default unchanged keeps following Blurt's.
  public static func isCustom(_ prompt: String) -> Bool {
    guard let trimmed = prompt.trimmedNonEmpty() else {
      return false
    }
    return RewriteMode.allCases.allSatisfy { mode in trimmed != defaultText(for: mode).trimmedNonEmpty() }
  }

  static func instruction(prompt: String, context: TranscriptionContext?, mode: RewriteMode) -> String {
    let blurts = CleanupInstruction.sendable(
      appending: context?.styleInstructions,
      mode: mode,
      script: context?.outputScript ?? .native,
      after: context?.priorText
    )
    guard isCustom(prompt), let custom = prompt.trimmedNonEmpty() else {
      return blurts
    }
    // `sendable` is either the base instruction alone or the styled one followed
    // by the preferences; keep the preferences and swap the instruction.
    for lead in [CleanupInstruction.styled(for: mode), CleanupInstruction.base(for: mode)]
    where blurts.hasPrefix(lead) {
      return custom + blurts.dropFirst(lead.count)
    }
    return custom
  }
}
