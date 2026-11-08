import type { Job } from '../api.ts'
import { formatShare } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { Bead, ShareBar } from './charts.tsx'

// How many of the last messages of a job are shown
const SHOWN_MESSAGES = 6

const STATUS_TONES: Record<Job['status'], string> = {
  queued: 'var(--status-closed)',
  running: 'var(--status-new)',
  done: 'var(--severity-low)',
  failed: 'var(--severity-critical)',
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB')
}

// Where a long job is: its state and its stage, how far it went, and its last messages (written by the job itself,
// in English like the other messages of the backend)
export function JobProgress({ job }: { job: Job }) {
  const { lang, t } = useI18n()
  const stage = job.stage ? (t.jobs.stages[job.stage] ?? job.stage) : null
  const messages = job.events.slice(-SHOWN_MESSAGES)
  return (
    <div className="job" aria-live="polite">
      <div className="job-head">
        <span className="state">
          <Bead tone={STATUS_TONES[job.status]} />
          {t.jobs.status[job.status]}
          {stage && job.status !== 'done' && <span className="text-text-tertiary">· {stage}</span>}
        </span>
        <span className="job-figure">
          {job.status === 'done' || job.status === 'failed'
            ? t.jobs.at(clock(job.finished_at ?? job.created_at))
            : formatShare(job.progress, lang)}
        </span>
      </div>
      {job.status !== 'done' && job.status !== 'failed' && <ShareBar fraction={job.progress} tone="var(--status-new)" />}
      {job.error && <p className="job-error">{t.jobs.failed(job.error)}</p>}
      {messages.length > 0 && (
        <ol className="job-log">
          {messages.map((event) => (
            <li key={event.id}>
              <span className="job-at">{clock(event.at)}</span>
              <span className="min-w-0">{event.message}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
