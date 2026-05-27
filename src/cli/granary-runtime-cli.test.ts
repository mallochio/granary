import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { buildGranaryRuntime } from "./granary-runtime"

describe("buildGranaryRuntime CLI", () => {
  let tempDir = ""
  let output = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
    output = ""
  })

  test("logs prints processing log and progress summary", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-logs-"))
    const meetingPath = join(tempDir, "meetings", "m1", "analysis")
    await mkdir(meetingPath, { recursive: true })
    await Bun.write(
      join(meetingPath, "processing-log.jsonl"),
      `${JSON.stringify({ stage: "transcription", status: "completed" })}\n`,
    )

    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["logs", "m1"])
    expect(result.exitCode).toBe(0)
    expect(output).toContain("transcription")
  })

  test("export writes markdown bundle", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-cli-"))
    const mediaPath = join(tempDir, "v.mp4")
    await Bun.write(mediaPath, "fake")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Sync" })
    await mkdir(join(meeting.localPath, "analysis"), { recursive: true })
    await Bun.write(join(meeting.localPath, "analysis", "notes.md"), "# Notes")
    await Bun.write(
      join(meeting.localPath, "analysis", "transcript.normalized.json"),
      JSON.stringify({
        speakers: [],
        segments: [{ id: "t1", speakerId: "s1", startMs: 0, endMs: 1000, text: "Hi" }],
      }),
    )

    const outPath = join(tempDir, "out.md")
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["export", "m1", outPath])
    expect(result.exitCode).toBe(0)
    expect(await Bun.file(outPath).text()).toContain("Hi")
  })

  test("version prints package version", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-ver-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["version"])
    expect(result.exitCode).toBe(0)
    expect(output).toMatch(/granary \d+\.\d+\.\d+/)
  })

  test("--help prints top-level help", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-help-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["--help"])
    expect(result.exitCode).toBe(0)
    expect(output).toContain("Usage:")
    expect(output).toContain("chat --tui")
  })

  test("chat --all uses demo LLM", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-chat-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: { GRANARY_LLM_PROVIDER: "demo" },
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["chat", "--all", "roadmap"])
    expect(result.exitCode).toBe(0)
    expect(output).toContain("Thinking")
  })

  test("passes process commands to the injected shell runner", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-runtime-runner-"))
    const commands: string[][] = []
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write() {} },
      runShellCommand: async (command) => { commands.push(command) },
      runCli: async (_args, options) => {
        await options.runCommand?.(["ffmpeg", "-version"])
        return { exitCode: 0 }
      },
    })

    const result = await runtime.run(["process", "m1", "--demo"])
    expect(result.exitCode).toBe(0)
    expect(commands).toEqual([["ffmpeg", "-version"]])
  })

  test("passes env provider config and built-in registry to process commands", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-runtime-"))
    const seen: unknown[] = []
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {
        GRANARY_TRANSCRIPTION_PROVIDER: "demo",
        GRANARY_SOCIAL_PROVIDER: "demo",
        GRANARY_LLM_PROVIDER: "demo",
      },
      stdout: { write() {} },
      runCli: async (_args, options) => {
        seen.push({ hasRegistry: !!options.registry, providerConfig: options.providerConfig })
        return { exitCode: 0 }
      },
    })

    const result = await runtime.run(["process", "m1"])
    expect(result.exitCode).toBe(0)
    expect(seen).toEqual([{
      hasRegistry: true,
      providerConfig: {
        transcriptionProviderId: "demo",
        socialProviderId: "demo",
        llmProviderId: "demo",
        interhumanApiKey: undefined,
        openRouterApiKey: undefined,
        openRouterModel: undefined,
        mistralApiKey: undefined,
        mistralTranscriptionModel: undefined,
      },
    }])
  })

  test("registers the Mistral provider when MISTRAL_API_KEY is set", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-runtime-mistral-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {
        GRANARY_TRANSCRIPTION_PROVIDER: "mistral",
        GRANARY_SOCIAL_PROVIDER: "demo",
        GRANARY_LLM_PROVIDER: "demo",
        MISTRAL_API_KEY: "mistral-key",
      },
      stdout: { write() {} },
      runCli: async (_args, options) => {
        expect(options.registry?.transcriptionProviders.has("mistral")).toBe(true)
        return { exitCode: 0 }
      },
    })

    await runtime.run(["process", "m1"])
  })
})
