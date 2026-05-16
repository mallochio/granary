import type { ExtensionRegistry, GranaryExtension } from "./extension-registry"

export async function loadExtensions(
  registry: ExtensionRegistry,
  extensions: GranaryExtension[],
): Promise<void> {
  for (const extension of extensions) {
    await registry.load(extension)
  }
}
