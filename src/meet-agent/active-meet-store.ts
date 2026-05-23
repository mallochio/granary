let activeMeetingId: string | undefined
let activeSessionId: string | undefined

export function setActiveMeetSession(meetingId: string, sessionId: string) {
  activeMeetingId = meetingId
  activeSessionId = sessionId
}

export function getActiveMeetSession(): { meetingId: string; sessionId: string } | undefined {
  if (!activeMeetingId || !activeSessionId) return undefined
  return { meetingId: activeMeetingId, sessionId: activeSessionId }
}

export function clearActiveMeetSession() {
  activeMeetingId = undefined
  activeSessionId = undefined
}
