import { resolveProviderConfig } from "../cli/provider-config"
import { createBuiltInExtensions } from "../extensions/built-ins"
import { loadDiscoveredExtensions } from "./discover-extensions"
import { type ExtensionHost, createExtensionHost } from "./extension-host"
import { loadExtensions } from "./load-extensions"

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
