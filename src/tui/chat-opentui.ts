import {
  BoxRenderable,
  InputRenderable,
  InputRenderableEvents,
  ScrollBoxRenderable,
  TextRenderable,
  bold,
  createCliRenderer,
  dim,
  fg,
  t,
} from "@opentui/core"

import type { ChatScope } from "../chat-scope"
import type { ChatMessageLine } from "./meeting-app-model"
import { clearRenderableChildren } from "./opentui-mount"
import { parseChatSubmit } from "./parse-chat-submit"

export type ChatTuiDeps = {
  granaryHome: string
  meetingId?: string
  initialScope?: ChatScope
  listMeetings: () => Promise<Array<{ id: string; title: string }>>
  onSubmit: (input: { meetingId?: string; text: string; scope: ChatScope; history?: ChatMessageLine[] }) => Promise<ChatMessageLine>
  modelLabel?: string
  testing?: boolean
}

const ChatPalette = {
  bg: "#202532",
  panel: "#262c3a",
  panelSoft: "#2e333d",
  input: "#313238",
  border: "#4b5262",
  accent: "#64b5f6",
  user: "#f2c97d",
  assistant: "#a8d8a0",
  muted: "#9ba3b4",
  text: "#eef2f8",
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

  const renderer = await createCliRenderer({
    exitOnCtrlC: true,
    backgroundColor: ChatPalette.bg,
    testing: deps.testing,
    onDestroy() {
      resolveClose?.()
    },
  })

  const shell = new BoxRenderable(renderer, {
    flexDirection: "column",
    width: "100%",
    height: "100%",
    backgroundColor: ChatPalette.bg,
    border: false,
  })
  renderer.root.add(shell)

  const header = new BoxRenderable(renderer, {
    width: "100%",
    height: 3,
    paddingX: 1,
    backgroundColor: ChatPalette.bg,
    flexDirection: "column",
  })
  const titleText = new TextRenderable(renderer, {
    content: t`${bold(fg(ChatPalette.text)("Granary"))} ${fg(ChatPalette.accent)("Chat")}`,
  })
  const scopeText = new TextRenderable(renderer, { content: "" })
  const bodyScroll = new ScrollBoxRenderable(renderer, {
    flexGrow: 1,
    width: "100%",
    paddingX: 1,
    backgroundColor: ChatPalette.bg,
    border: false,
    stickyScroll: true,
    stickyStart: "bottom",
    viewportOptions: { backgroundColor: ChatPalette.bg },
    contentOptions: { backgroundColor: ChatPalette.bg },
  })
  const inputPanel = new BoxRenderable(renderer, {
    width: "100%",
    height: 3,
    paddingX: 1,
    paddingY: 1,
    backgroundColor: ChatPalette.input,
  })
  const chatInput = new InputRenderable(renderer, {
    width: "100%",
    placeholder: "Add a follow-up",
    backgroundColor: ChatPalette.input,
    focusedBackgroundColor: ChatPalette.input,
    textColor: ChatPalette.text,
    cursorColor: ChatPalette.accent,
  })
  const footer = new BoxRenderable(renderer, {
    width: "100%",
    height: 1,
    paddingX: 1,
    backgroundColor: ChatPalette.bg,
    flexDirection: "row",
    justifyContent: "space-between",
  })
  const modelText = new TextRenderable(renderer, { content: t`${dim(`model ${deps.modelLabel ?? "demo"}`)}` })
  const helpText = new TextRenderable(renderer, { content: t`${dim("a scope  /all query  q quit")}` })
  header.add(titleText)
  header.add(scopeText)
  shell.add(header)
  shell.add(bodyScroll)
  inputPanel.add(chatInput)
  shell.add(inputPanel)
  footer.add(modelText)
  footer.add(helpText)
  shell.add(footer)

  const refresh = async () => {
    const meetings = await deps.listMeetings()
    if (!meetingId && chatScope === "meeting" && meetings[0]) meetingId = meetings[0].id
    const meetingTitle = meetings.find((item) => item.id === meetingId)?.title ?? meetingId ?? "all meetings"
    scopeText.content = t`${dim("scope:")} ${fg(ChatPalette.muted)(chatScope === "all" ? "All meetings" : meetingTitle)}`
    clearRenderableChildren(bodyScroll)
    for (const message of chatHistory) {
      bodyScroll.add(chatMessageCard(renderer, message))
      if (message.sources?.length) {
        bodyScroll.add(sourceCard(renderer, message.sources))
      }
    }
    if (chatPending) {
      bodyScroll.add(new TextRenderable(renderer, { content: t`${dim("  Granary is thinking…")}`, marginBottom: 1 }))
    }
  }

  chatInput.on(InputRenderableEvents.ENTER, async () => {
    if (chatPending) return
    const text = chatInput.value.trim()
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
    const history = chatHistory.slice()
    chatHistory.push({ role: "user", content: text })
    chatPending = true
    await refresh()
    try {
      chatHistory.push(await deps.onSubmit({ meetingId: scope === "meeting" ? meetingId : undefined, text: query, scope, history }))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      chatHistory.push({ role: "assistant", content: `Error: ${msg}` })
    } finally {
      chatPending = false
      await refresh()
    }
  })

  await refresh()
  chatInput.focus()
  await closePromise
  return 0
}

function chatMessageCard(renderer: Awaited<ReturnType<typeof createCliRenderer>>, message: ChatMessageLine) {
  const isUser = message.role === "user"
  const card = new BoxRenderable(renderer, {
    width: "100%",
    paddingX: 1,
    paddingY: 1,
    marginBottom: 1,
    backgroundColor: isUser ? ChatPalette.panelSoft : ChatPalette.panel,
    border: false,
    flexDirection: "column",
  })
  card.add(new TextRenderable(renderer, {
    content: t`${bold(fg(isUser ? ChatPalette.user : ChatPalette.assistant)(isUser ? "You" : "Granary"))}`,
  }))
  card.add(new TextRenderable(renderer, {
    content: formatMessageContent(message.content),
    fg: ChatPalette.text,
  }))
  return card
}

function sourceCard(renderer: Awaited<ReturnType<typeof createCliRenderer>>, sources: NonNullable<ChatMessageLine["sources"]>) {
  const card = new BoxRenderable(renderer, {
    width: "100%",
    paddingX: 1,
    marginBottom: 1,
    backgroundColor: ChatPalette.bg,
    border: ["left"],
    borderColor: ChatPalette.border,
    flexDirection: "column",
  })
  card.add(new TextRenderable(renderer, { content: t`${dim("sources")}` }))
  for (const source of sources) {
    card.add(new TextRenderable(renderer, {
      content: t`${fg(ChatPalette.muted)("•")} ${fg(ChatPalette.text)(source.meetingTitle)} ${dim(source.snippet)}`,
    }))
  }
  return card
}

function formatMessageContent(content: string): string {
  return content
    .trim()
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^[-*] /gm, "• ")
}
