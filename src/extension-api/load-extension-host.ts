import { createExtensionHost, type ExtensionHost } from "./extension-host"
import { loadExtensions } from "./load-extensions"
import { loadDiscoveredExtensions } from "./discover-extensions"
import { createBuiltInExtensions } from "../extensions/built-ins"
import { resolveProviderConfig } from "../cli/provider-config"

export async function loadExtensionHost(env: Record<string, string | undefined>, granaryHome: string): Promise<ExtensionHost> {
  const host = createExtensionHost()
  const providerConfig = resolveProviderConfig(env)

  await loadExtensions(host.registry, createBuiltInExtensions({
    interhumanApiKey: providerConfig.interhumanApiKey,
    openRouterApiKey: providerConfig.openRouterApiKey,
    openRouterModel: providerConfig.openRouterModel,
    mistralApiKey: providerConfig.mistralApiKey,
    mistralTranscriptionModel: providerConfig.mistralTranscriptionModel,
    deepgramApiKey: providerConfig.deepgramApiKey,
  }))

  await loadDiscoveredExtensions(host, { granaryHome, env })
  return host
}
