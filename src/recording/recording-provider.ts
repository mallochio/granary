export type RecordingDevice = {
  id: string
  label: string
  kind: "audio" | "video" | "system-audio"
}

export type RecordingSession = {
  meetingId: string
  title: string
  outputPath: string
  startedAt: string
}

export type StartRecordingInput = {
  meetingPath: string
  meetingId: string
  title: string
  audioDeviceId?: string
  durationMs?: number
}

export type RecordingProvider = {
  listDevices(): Promise<RecordingDevice[]>
  startRecording(input: StartRecordingInput): Promise<{ 
    session: RecordingSession
    wait(): Promise<void>
    stop(): void 
  }>
}
