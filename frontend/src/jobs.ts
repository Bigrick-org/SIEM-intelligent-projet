// The long jobs of the harness (backend/jobs.py), followed from the page that starts them: the retraining of the
// classifier, a report, the evaluation of the language models

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { fetchJob, fetchJobs, startJob, type Job, type JobKind } from './api.ts'
import { useI18n } from './i18n.ts'

const POLL_MS = 1000

export function finished(job: Job | null | undefined) {
  return job?.status === 'done' || job?.status === 'failed'
}

// The last job of this kind, read again every second while it runs, and the way to start one.
// When it finishes, the views named in refresh are read again: they show what it changed.
export function useJob(kind: JobKind, refresh: string[]) {
  const { lang } = useI18n()
  const queryClient = useQueryClient()
  const latest = useQuery({ queryKey: ['jobs', kind], queryFn: () => fetchJobs(kind, 1).then((jobs) => jobs[0] ?? null) })
  const [started, setStarted] = useState<number | null>(null)
  const id = started ?? latest.data?.id ?? null

  const job = useQuery({
    queryKey: ['job', id],
    queryFn: () => fetchJob(id!),
    enabled: id !== null,
    refetchInterval: (query) => (finished(query.state.data) ? false : POLL_MS),
  })

  // Once it ends, while the page watched it run
  const wasRunning = useRef(false)
  const status = job.data?.status
  useEffect(() => {
    if (status === 'queued' || status === 'running') {
      wasRunning.current = true
    } else if (finished(job.data) && wasRunning.current) {
      wasRunning.current = false
      for (const key of refresh) void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }, [status, job.data, queryClient, refresh])

  const start = useMutation({
    mutationFn: (model?: string) => startJob(kind, lang, model),
    onSuccess: (created) => {
      queryClient.setQueryData(['job', created.id], created)
      setStarted(created.id)
    },
  })

  return {
    job: job.data ?? null,
    running: job.data?.status === 'queued' || job.data?.status === 'running',
    start: () => start.mutate(undefined),
    // With the model a pull downloads
    startWith: (model: string) => start.mutate(model),
    starting: start.isPending,
    startError: start.error,
  }
}
