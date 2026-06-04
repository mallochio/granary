import { resolveProviderConfig } from "../cli/provider-config"
import { loadGranaryConfig } from "../config/granary-config"
import { createBuiltInExtensions } from "../extensions/built-ins"
import { loadDiscoveredExtensions } from "./discover-extensions"
import { type ExtensionHost, createExtensionHost } from "./extension-host"
import { loadExtensions } from "./load-extensions"

export async function loadExtensionHost(env: Record<string, string | undefined>, granaryHome: string): Promise<ExtensionHost> {
  const host = createExtensionHost()
  const providerConfig = resolveProviderConfig(env, await loadGranaryConfig(granaryHome))

  await loadExtensions(host.registry, createBuiltInExtensions({
    interhumanApiKey: providerConfig.interhumanApiKey,
    fetch,
    readFile: async (path) => new Blob([await Bun.file(path).bytes()]),
    openRouterApiKey: providerConfig.openRouterApiKey,
    openRouterModel: providerConfig.openRouterModel,
    openRouterVisionModel: providerConfig.openRouterVisionModel,
    mistralApiKey: providerConfig.mistralApiKey,
    mistralTranscriptionModel: providerConfig.mistralTranscriptionModel,
  }))

  await loadDiscoveredExtensions(host, { granaryHome, env })
  return host
}
