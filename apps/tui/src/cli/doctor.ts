export type DoctorCheck = { name: string; ok: boolean }

export type DoctorResult = {
  ok: boolean
  checks: DoctorCheck[]
}

export async function doctor(input: {
  env: Record<string, string | undefined>
  hasCommand(command: string): Promise<boolean>
}): Promise<DoctorResult> {
  const checks = [
    { name: "ffmpeg", ok: await input.hasCommand("ffmpeg") },
    { name: "ffprobe", ok: await input.hasCommand("ffprobe") },
    { name: "INTERHUMAN_API_KEY", ok: Boolean(input.env.INTERHUMAN_API_KEY) },
    { name: "OPENROUTER_API_KEY", ok: Boolean(input.env.OPENROUTER_API_KEY) },
    { name: "ASSEMBLYAI_API_KEY", ok: Boolean(input.env.ASSEMBLYAI_API_KEY) },
  ]

  return { ok: checks.every((check) => check.ok), checks }
}
