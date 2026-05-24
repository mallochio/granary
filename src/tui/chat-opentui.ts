import {
  BoxRenderable,
  InputRenderable,
  InputRenderableEvents,
  ScrollBoxRenderable,
  TextRenderable,
  createCliRenderer,
  dim,
  fg,
  t,
} from "@opentui/core"
import type { ChatScope } from "../chat-scope"
import { GranaryTheme } from "./granary-tui-theme"
import type { ChatMessageLine } from "./meeting-app-model"
import { clearRenderableChildren } from "./opentui-mount"
import { parseChatSubmit } from "./parse-chat-submit"

export type ChatTuiTestDrive = {
  submitText: (text: string) => Promise<void>
  getScope: () => ChatScope
  getHistory: () => readonly ChatMessageLine[]
  destroy: () => void
}

export type ChatTuiDeps = {
  granaryHome: string
  meetingId?: string
  initialScope?: ChatScope
  listMeetings: () => Promise<Array<{ id: string; title: string }>>
  onSubmit: (input: { meetingId?: string; text: string; scope: ChatScope }) => Promise<ChatMessageLine>
  testing?: boolean
  createRenderer?: typeof createCliRenderer
  onTestDrive?: (drive: ChatTuiTestDrive) => Promise<void>
}

export async function runChatOpenTui(deps: ChatTuiDeps): Promise<number> {
  const chatHistory: ChatMessageLine[] = []
  let chatScope: ChatScope = deps.initialScope ?? (deps.meetingId ? "meeting" : "all")
  let meetingId = deps.meetingId
  let chatPending = false

  let resolveClose: () => void
  const closePromise = new Promise<void>((resolve) => {
    resolveClose = resolve
  })

  const createRenderer = deps.createRenderer ?? createCliRenderer
  const renderer = await createRenderer({
    exitOnCtrlC: true,
    backgroundColor: GranaryTheme.bg,
    testing: deps.testing ?? Boolean(deps.onTestDrive),
    onDestroy() {
      resolveClose?.()
    },
  })

  const shell = new BoxRenderable(renderer, {
    flexDirection: "column",
    width: "100%",
    height: "100%",
    backgroundColor: GranaryTheme.bg,
    border: false,
  })
  renderer.root.add(shell)

  const header = new TextRenderable(renderer, { content: t`${fg(GranaryTheme.accent)("Granary Chat")}` })
  const scopeText = new TextRenderable(renderer, { content: "" })
  const bodyScroll = new ScrollBoxRenderable(renderer, {
    flexGrow: 1,
    width: "100%",
    backgroundColor: GranaryTheme.bg,
    border: false,
  })
  const chatInput = new InputRenderable(renderer, {
    width: "100%",
    height: 3,
    placeholder: "Ask about your meetings…  (/all query, a toggles scope, q quit)",
    backgroundColor: GranaryTheme.bgElevated,
    focusedBackgroundColor: GranaryTheme.bgSelected,
    textColor: GranaryTheme.text,
    cursorColor: GranaryTheme.accent,
  })
  shell.add(header)
  shell.add(scopeText)
  shell.add(bodyScroll)
  shell.add(chatInput)

  const refresh = async () => {
    const meetings = await deps.listMeetings()
    if (!meetingId && chatScope === "meeting" && meetings[0]) meetingId = meetings[0].id
    const meetingTitle = meetings.find((item) => item.id === meetingId)?.title ?? meetingId ?? "all meetings"
    const homeDim = dim(`· ${deps.granaryHome}`)
    scopeText.content = t`${dim("scope:")} ${fg(GranaryTheme.textMuted)(chatScope === "all" ? "All meetings" : meetingTitle)} ${homeDim}`
    clearRenderableChildren(bodyScroll)
    for (const message of chatHistory) {
      const label = message.role === "user" ? fg(GranaryTheme.chatUser)("You") : fg(GranaryTheme.chatAssistant)("Granary")
      bodyScroll.add(new TextRenderable(renderer, { content: t`${label}: ${message.content}` }))
      if (message.sources?.length) {
        for (const source of message.sources) {
          bodyScroll.add(new TextRenderable(renderer, {
            content: t`${dim("  • ")}${source.meetingTitle}: ${source.snippet}`,
          }))
        }
      }
    }
    if (chatPending) {
      bodyScroll.add(new TextRenderable(renderer, { content: t`${dim("Granary is thinking…")}` }))
    }
  }

  const handleInput = async (value: string) => {
    if (chatPending) return
    const text = value.trim()
    if (!text) return
    chatInput.value = ""
    if (text === "q") {
      renderer.destroy()
      return
    }
    if (text === "a") {
      chatScope = chatScope === "all" ? "meeting" : "all"
      await refresh()
      return
    }
    const { scope, query } = parseChatSubmit(text, chatScope)
    if (!query.trim()) return
    chatHistory.push({ role: "user", content: text })
    chatPending = true
    await refresh()
    try {
      chatHistory.push(await deps.onSubmit({ meetingId: scope === "meeting" ? meetingId : undefined, text: query, scope }))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      chatHistory.push({ role: "assistant", content: `Error: ${msg}` })
    } finally {
      chatPending = false
      await refresh()
    }
  }

  chatInput.on(InputRenderableEvents.INPUT, (value) => {
    void handleInput(value)
  })

  await refresh()
  chatInput.focus()

  if (deps.onTestDrive) {
    await deps.onTestDrive({
      submitText: handleInput,
      getScope: () => chatScope,
      getHistory: () => [...chatHistory],
      destroy: () => renderer.destroy(),
    })
  }

  await closePromise
  return 0
}
