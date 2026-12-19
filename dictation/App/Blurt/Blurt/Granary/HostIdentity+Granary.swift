import BlurtEngine

/// Granary's identity: its own bundle id, Keychain service, settings prefix and
/// log folder, so it runs beside a stock Blurt install without reading or
/// overwriting Blurt's key, settings or Accessibility grant. Mirrors
/// `HostIdentity.blurt` / `.blurtDev`: the debug build differs only in its
/// Keychain item and Library folder (see `BlurtApp.init`).
extension HostIdentity {
  static let granary = Self(
    productName: "Granary",
    subsystem: "io.github.mallochio.granary",
    keychainService: "granary",
    defaultsPrefix: "Granary",
    logDirectoryName: "Granary"
  )

  static let granaryDev = Self(
    productName: "Granary",
    subsystem: "io.github.mallochio.granary",
    keychainService: "granary-dev",
    defaultsPrefix: "Granary",
    logDirectoryName: "Granary",
    dataDirectoryName: "Granary Dev"
  )
}
