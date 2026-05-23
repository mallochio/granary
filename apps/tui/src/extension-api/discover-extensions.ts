import { join } from "node:path"
import { readdir } from "node:fs/promises"
import { pathToFileURL } from "node:url"

import type { GranaryExtension } from "./extension-registry"
import type { ExtensionHost } from "./extension-host"

export async function discoverExtensionModulePaths(input: {
  granaryHome: string
  env: Record<string, string | undefined>
}): Promise<string[]> {
  const paths: string[] = []
  const envPaths = input.env.GRANARY_EXTENSIONS?.split(":").map((value) => value.trim()).filter(Boolean) ?? []
  paths.push(...envPaths)

  const extensionsDir = join(input.granaryHome, "extensions")
  try {
    const entries = await readdir(extensionsDir)
    for (const entry of entries) {
      if (entry.endsWith(".ts") || entry.endsWith(".js")) {
        paths.push(join(extensionsDir, entry))
      }
    }
  } catch {
    // no extensions directory
  }

  return paths
}

export async function loadDiscoveredExtensions(
  host: ExtensionHost,
  input: { granaryHome: string; env: Record<string, string | undefined> },
): Promise<void> {
  const paths = await discoverExtensionModulePaths(input)
  for (const modulePath of paths) {
    const imported = await import(pathToFileURL(modulePath).href)
    const extension = (imported.default ?? imported) as GranaryExtension
    if (typeof extension === "function") {
      await host.load(extension)
    }
  }
}
