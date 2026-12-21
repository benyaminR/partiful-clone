/** A piece of background work the scheduler runs every interval, given the time it runs at. */
export interface Job {
  name: string
  run: (now: Date) => Promise<void>
}

export interface Scheduler {
  /** Runs every job once each interval, the first time one interval from now. */
  start: () => void
  /** Stops scheduling jobs and waits for the runs in progress to finish. */
  stop: () => Promise<void>
}

/**
 * The API's in-process scheduler. A job is never run again while its last run is in progress,
 * and a job that fails is reported to `onError` and run again at the next interval.
 */
export function createScheduler({ jobs, intervalMs, clock, onError }: {
  jobs: readonly Job[]
  intervalMs: number
  clock: () => Date
  onError: (job: Job, error: unknown) => void
}): Scheduler {
  const runs = new Map<Job, Promise<void>>()
  let timer: NodeJS.Timeout | undefined

  function runDueJobs() {
    for (const job of jobs) {
      if (runs.has(job)) continue
      const run = job.run(clock())
        .catch((error: unknown) => onError(job, error))
        .finally(() => runs.delete(job))
      runs.set(job, run)
    }
  }

  return {
    start() {
      if (timer !== undefined) return
      timer = setInterval(runDueJobs, intervalMs)
      timer.unref()
    },
    async stop() {
      clearInterval(timer)
      timer = undefined
      await Promise.all(runs.values())
    },
  }
}
