import { IconFilterBolt } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { ACTION_ICONS, VERDICT_TONES } from '../alertValues.ts'
import { useAlertAction } from '../analyst.ts'
import type { AlertDetail, AlertEvent } from '../api.ts'
import { formatDateTime, formatNumber } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { incidentHref } from '../pages/index.ts'
import { Bead } from './charts.tsx'
import { GlowButton } from './GlowButton.tsx'
import { Section } from './Panels.tsx'

// The history of an alert, on its page: the decision of the triage, then what the analysts did, oldest first,
// and under it the box to add a note
export function AlertHistory({ alert }: { alert: AlertDetail }) {
  const { lang, t } = useI18n()
  const action = useAlertAction(alert.id)
  const [note, setNote] = useState('')

  const who = (name: string) => name || t.someAnalyst
  const triage = alert.triage_action === 'close'
    ? alert.triage_tier === 'rules' ? t.history.closedByRules : t.history.closedByModel
    : t.history.escalated

  function describe(event: AlertEvent) {
    const verdict = event.verdict ? t.verdicts[event.verdict] : ''
    if (event.action === 'close') return t.history.close(who(event.analyst), verdict)
    if (event.action === 'review') return t.history.review(who(event.analyst), verdict)
    return t.history[event.action](who(event.analyst))
  }

  function addNote(event: FormEvent) {
    event.preventDefault()
    if (!note.trim()) return
    action.mutate({ action: 'comment', comment: note.trim() }, { onSuccess: () => setNote('') })
  }

  return (
    <Section title={t.sections.history}>
      <ol className="history">
        <li className="history-entry">
          <IconFilterBolt size={16} stroke={2} className="history-icon" />
          <div className="min-w-0">
            <span className="history-text">{triage}</span>
            <span className="history-at">{formatDateTime(alert.detected_at)}</span>
          </div>
        </li>
        {alert.history.map((event, index) => {
          const Icon = ACTION_ICONS[event.action]
          return (
            <li key={index} className="history-entry" data-action={event.action}>
              <Icon size={16} stroke={2} className="history-icon" />
              <div className="min-w-0">
                <span className="history-text">
                  {event.verdict && <Bead tone={VERDICT_TONES[event.verdict]} />}
                  {describe(event)}
                </span>
                {/* Taken on the whole incident, or on the alerts like this one */}
                {event.incident_id ? (
                  <span className="history-others">
                    <a className="text-link" href={incidentHref(event.incident_id)}>
                      {t.history.onIncident(t.incidents.number(event.incident_id), event.batch_size)}
                    </a>
                  </span>
                ) : event.batch_size > 1 && (
                  <span className="history-others">{t.history.others(formatNumber(event.batch_size - 1, lang))}</span>
                )}
                {event.comment && <p className="history-comment">{event.comment}</p>}
                <span className="history-at">{formatDateTime(event.at)}</span>
              </div>
            </li>
          )
        })}
      </ol>
      {action.isError && <p className="chat-hint chat-failure px-4 pb-2">{t.actions.failed(action.error.message)}</p>}
      <form className="panel-footer history-form" onSubmit={addNote}>
        <input
          className="chat-input"
          value={note}
          maxLength={2000}
          placeholder={t.history.notePlaceholder}
          aria-label={t.history.notePlaceholder}
          onChange={(event) => setNote(event.target.value)}
        />
        <GlowButton type="submit" size="sm" className="toolbar-btn" disabled={!note.trim() || action.isPending}>
          {t.history.add}
        </GlowButton>
      </form>
    </Section>
  )
}
