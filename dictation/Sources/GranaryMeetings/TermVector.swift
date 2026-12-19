/// The memory index's "embedding": a bag of words scaled to unit length, and
/// cosine similarity between two. A port of Granary's TypeScript
/// `local-embedding.ts`, kept exact: words are runs of ASCII letters, digits and
/// underscores (JavaScript's `\w`), lowercased, longer than two characters and
/// not stop words.
enum TermVector {
  static let stopWords: Set<String> = ["the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "is", "was", "are", "be"]

  static func embed(_ text: String) -> [String: Double] {
    var counts: [String: Double] = [:]
    for token in words(in: text.lowercased()) where token.count > 2 && !stopWords.contains(token) {
      counts[token, default: 0] += 1
    }
    let magnitude = counts.values.reduce(0) { $0 + $1 * $1 }.squareRoot()
    let scale = magnitude == 0 ? 1 : magnitude
    return counts.mapValues { $0 / scale }
  }

  static func cosine(_ lhs: [String: Double], _ rhs: [String: Double]) -> Double {
    lhs.reduce(0) { sum, entry in sum + entry.value * (rhs[entry.key] ?? 0) }
  }

  /// Runs of `[A-Za-z0-9_]`; everything else separates words.
  static func words(in text: String) -> [String] {
    var words: [String] = []
    var current = ""
    for scalar in text.unicodeScalars {
      if isWordScalar(scalar) {
        current.unicodeScalars.append(scalar)
      } else if !current.isEmpty {
        words.append(current)
        current = ""
      }
    }
    if !current.isEmpty {
      words.append(current)
    }
    return words
  }

  static func isWordScalar(_ scalar: Unicode.Scalar) -> Bool {
    switch scalar {
    case "a"..."z", "A"..."Z", "0"..."9", "_":
      true

    default:
      false
    }
  }
}

/// Maximal marginal relevance: picks `limit` candidates, each time the one whose
/// relevance most outweighs its likeness to those already picked. A port of
/// `mmr-rerank.ts` (λ = 0.7).
enum MMR {
  struct Candidate: Equatable {
    let id: String
    let content: String
    let score: Double
  }

  static func rerank(_ candidates: [Candidate], limit: Int, lambda: Double = 0.7) -> [Candidate] {
    var remaining = candidates.map { ($0, TermVector.embed($0.content)) }
    var selected: [(Candidate, [String: Double])] = []
    while selected.count < limit, !remaining.isEmpty {
      var bestIndex = 0
      var bestScore = -Double.infinity
      for (index, item) in remaining.enumerated() {
        let redundancy = selected.isEmpty ? 0 : selected.map { TermVector.cosine(item.1, $0.1) }.max() ?? 0
        let mmr = lambda * item.0.score - (1 - lambda) * redundancy
        if mmr > bestScore {
          bestScore = mmr
          bestIndex = index
        }
      }
      selected.append(remaining.remove(at: bestIndex))
    }
    return selected.map(\.0)
  }
}
