import { basename } from "node:path"
import { pathToFileURL } from "node:url"

import type { ExtensionRegistry, GranaryExtension } from "./extension-registry"
import { loadExtensions } from "./load-extensions"

export async function loadExternalExtensions(
  registry: ExtensionRegistry,
  modulePaths: string[],
): Promise<void> {
  const extensions: GranaryExtension[] = []

  for (const modulePath of modulePaths) {
    const imported = await import(pathToFileURL(modulePath).href)
    const extension = (imported.default ?? imported) as GranaryExtension
    if (typeof extension !== "function") {
      throw new Error(`extension ${basename(modulePath)} must default-export a registration function`)
    }
    extensions.push(extension)
  }

  await loadExtensions(registry, extensions)
}

export function resolveExternalExtensionPaths(env: Record<string, string | undefined>): string[] {
  const paths: string[] = []
  if (env.GRANARY_EXTENSIONS) {
    paths.push(...env.GRANARY_EXTENSIONS.split(":").map((value) => value.trim()).filter(Boolean))
  }
  return paths
}
