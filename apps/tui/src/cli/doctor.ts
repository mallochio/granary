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
}): Promise<DoctorResult> {
  const config = resolveProviderConfig(input.env)
  const checks: DoctorCheck[] = [
    { name: "ffmpeg", ok: await input.hasCommand("ffmpeg"), required: true },
    { name: "ffprobe", ok: await input.hasCommand("ffprobe"), required: true },
    ...providerChecks(config),
  ]

  const requiredFailed = checks.some((check) => check.required !== false && !check.ok)
  return { ok: !requiredFailed, checks }
}

function providerChecks(config: ProviderConfig): DoctorCheck[] {
  const checks: DoctorCheck[] = []

  if (config.llmProviderId !== "demo") {
    checks.push({
      name: "OPENROUTER_API_KEY",
      ok: Boolean(config.openRouterApiKey),
      required: config.llmProviderId === "openrouter",
    })
  }

  if (config.transcriptionProviderId !== "demo") {
    checks.push({
      name: "MISTRAL_API_KEY",
      ok: Boolean(config.mistralApiKey),
      required: config.transcriptionProviderId === "mistral",
    })
  }

  if (config.socialProviderId === "interhuman") {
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
