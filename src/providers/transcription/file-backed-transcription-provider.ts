export function createFileBackedTranscriptionProvider(transcriptPath: string) {
  return {
    async transcribe() {
      const data = await Bun.file(transcriptPath).json()
      return {
        speakers: data.speakers ?? [],
        segments: data.segments ?? [],
      }
    },
  }
}
