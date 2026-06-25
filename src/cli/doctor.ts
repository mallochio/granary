import type { GranaryConfig } from "../config/granary-config"
import { resolvePresentationConfig } from "../config/presentation-config"
import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { listRegisteredProviders } from "./doctor-providers"
import type { ProviderConfig } from "./provider-config"
import { resolveProviderConfig } from "./provider-config"

export type DoctorCheck = { name: string; ok: boolean; required?: boolean }

export type DoctorResult = {
  ok: boolean
  checks: DoctorCheck[]
}

export async function doctor(input: {
  env: Record<string, string | undefined>
  hasCommand(command: string): Promise<boolean>
  registry?: ExtensionRegistry
  granaryConfig?: GranaryConfig
}): Promise<DoctorResult> {
  const config = resolveProviderConfig(input.env, input.granaryConfig ?? {})
  const presentation = resolvePresentationConfig(input.granaryConfig?.presentation)
  const socialEnabled = input.granaryConfig?.social?.enabled ?? true
  const checks: DoctorCheck[] = [
    { name: "ffmpeg", ok: await input.hasCommand("ffmpeg"), required: true },
    { name: "ffprobe", ok: await input.hasCommand("ffprobe"), required: true },
    ...providerChecks(config, socialEnabled, presentation.curator.enabled, input.registry),
  ]

  if (!socialEnabled) {
    checks.push({ name: "social_disabled", ok: true, required: false })
  }

  if (input.registry) {
    const providers = listRegisteredProviders(input.registry)
    checks.push({ name: `extension_api_v${providers.apiVersion}`, ok: true, required: false })
    for (const id of providers.transcription) {
      checks.push({ name: `transcription:${id}`, ok: true, required: false })
    }
    for (const id of providers.llm) {
      checks.push({ name: `llm:${id}`, ok: true, required: false })
    }
    for (const id of providers.vision) {
      checks.push({ name: `vision:${id}`, ok: true, required: false })
    }
    for (const id of providers.social) {
      checks.push({ name: `social:${id}`, ok: true, required: false })
    }
  }

  const requiredFailed = checks.some((check) => check.required !== false && !check.ok)
  return { ok: !requiredFailed, checks }
}

function providerChecks(
  config: ProviderConfig,
  socialEnabled: boolean,
  curatorEnabled: boolean,
  registry?: ExtensionRegistry,
): DoctorCheck[] {
  const checks: DoctorCheck[] = []

  if (config.llmProviderId !== "demo") {
    checks.push({
      name: "OPENROUTER_API_KEY",
      ok: Boolean(config.openRouterApiKey),
      required: config.llmProviderId === "openrouter",
    })
  }

  if (config.transcriptionProviderId !== "demo") {
    const isMistralBackedByOpenRouter = config.transcriptionProviderId === "mistral" && !config.mistralApiKey && config.openRouterApiKey
    checks.push({
      name: isMistralBackedByOpenRouter ? "OPENROUTER_API_KEY" : "MISTRAL_API_KEY",
      ok: isMistralBackedByOpenRouter ? true : Boolean(config.mistralApiKey),
      required: config.transcriptionProviderId === "mistral",
    })
  }

  if (curatorEnabled || config.visionProviderId !== "demo") {
    const hasVisionProvider = registry?.visionLlmProviders.has(config.visionProviderId) ?? config.visionProviderId === "demo"
    checks.push({
      name: `vision_provider:${config.visionProviderId}`,
      ok: hasVisionProvider,
      required: curatorEnabled,
    })
    if (config.visionProviderId === "openrouter") {
      checks.push({
        name: "OPENROUTER_API_KEY (vision)",
        ok: Boolean(config.openRouterApiKey),
        required: curatorEnabled,
      })
    }
  }

  if (socialEnabled && config.socialProviderId === "interhuman") {
    if (config.interhumanApiKey) {
      checks.push({ name: "INTERHUMAN_API_KEY", ok: true, required: false })
    } else {
      checks.push({
        name: "INTERHUMAN_API_KEY",
        ok: false,
        required: false,
      })
      checks.push({
        name: "interhuman_stub_warning",
        ok: false,
        required: false,
      })
    }
  }

  return checks
}
