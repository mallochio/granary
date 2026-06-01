type ProcessJob = {
  meetingId: string
  runFn: () => Promise<void>
}

class ProcessQueue {
  private queue: ProcessJob[] = []
  private running = false

  enqueue(meetingId: string, runFn: () => Promise<void>): void {
    this.queue.push({ meetingId, runFn })
    void this.drain()
  }

  private async drain(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()
        if (!job) continue
        try {
          await job.runFn()
        } catch (err) {
          console.error(`Background processing failed for ${job.meetingId}:`, err)
        }
      }
    } finally {
      this.running = false
      if (this.queue.length > 0) {
        void this.drain()
      }
    }
  }
}

export const processQueue = new ProcessQueue()
