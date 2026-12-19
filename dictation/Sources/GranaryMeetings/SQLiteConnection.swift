import SQLite3

/// A value bound to or read from SQLite.
enum SQLiteValue: Equatable {
  case text(String)
  case integer(Int)
  case real(Double)
  case null

  var text: String? {
    if case .text(let value) = self { value } else { nil }
  }

  var integer: Int? {
    if case .integer(let value) = self { value } else { nil }
  }

  var real: Double? {
    switch self {
    case .real(let value): value
    case .integer(let value): Double(value)
    default: nil
    }
  }
}

/// One connection to the system SQLite (no package: `import SQLite3`). The C
/// API's pointers stay in here; callers see Swift values only.
@safe
final class SQLiteConnection {
  struct Failure: Error, Equatable {
    let message: String
  }

  private let handle: OpaquePointer

  init(path: String) throws {
    var opened: OpaquePointer?
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX
    let status = unsafe sqlite3_open_v2(path, &opened, flags, nil)
    guard status == SQLITE_OK, let opened = unsafe opened else {
      unsafe sqlite3_close(opened)
      throw Failure(message: "Couldn't open \(path) (SQLite \(status))")
    }
    unsafe handle = opened
  }

  deinit {
    unsafe sqlite3_close(handle)
  }

  /// Runs one or more statements with no parameters and no rows.
  func execute(_ sql: String) throws {
    var message: UnsafeMutablePointer<CChar>?
    guard unsafe sqlite3_exec(handle, sql, nil, nil, &message) == SQLITE_OK else {
      let text = unsafe message.map { unsafe String(cString: $0) } ?? "SQLite error"
      unsafe sqlite3_free(message)
      throw Failure(message: text)
    }
  }

  /// Runs one statement with `values` bound in order, returning its rows.
  @discardableResult
  func query(_ sql: String, _ values: [SQLiteValue] = []) throws -> [[SQLiteValue]] {
    var prepared: OpaquePointer?
    guard unsafe sqlite3_prepare_v2(handle, sql, -1, &prepared, nil) == SQLITE_OK, let statement = unsafe prepared else {
      throw Failure(message: lastError)
    }
    defer { unsafe sqlite3_finalize(statement) }
    // SQLITE_TRANSIENT: SQLite copies the bound text before the call returns.
    let transient = unsafe unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    for (offset, value) in values.enumerated() {
      let index = Int32(offset + 1)
      switch value {
      case .text(let text):
        unsafe sqlite3_bind_text(statement, index, text, -1, transient)

      case .integer(let number):
        unsafe sqlite3_bind_int64(statement, index, Int64(number))

      case .real(let number):
        unsafe sqlite3_bind_double(statement, index, number)

      case .null:
        unsafe sqlite3_bind_null(statement, index)
      }
    }
    var rows: [[SQLiteValue]] = []
    while true {
      switch unsafe sqlite3_step(statement) {
      case SQLITE_ROW:
        let count = unsafe sqlite3_column_count(statement)
        rows.append((0..<count).map { unsafe column($0, of: statement) })

      case SQLITE_DONE:
        return rows

      default:
        throw Failure(message: lastError)
      }
    }
  }

  private var lastError: String {
    unsafe String(cString: sqlite3_errmsg(handle))
  }

  private func column(_ index: Int32, of statement: OpaquePointer) -> SQLiteValue {
    switch unsafe sqlite3_column_type(statement, index) {
    case SQLITE_INTEGER:
      return .integer(Int(unsafe sqlite3_column_int64(statement, index)))

    case SQLITE_FLOAT:
      return .real(unsafe sqlite3_column_double(statement, index))

    case SQLITE_NULL:
      return .null

    default:
      guard let text = unsafe sqlite3_column_text(statement, index) else {
        return .null
      }
      return .text(unsafe String(cString: text))
    }
  }
}
