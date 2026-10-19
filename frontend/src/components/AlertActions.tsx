import {
  IconArrowBackUp,
  IconCheck,
  IconChevronDown,
  IconCircleCheck,
  IconEyeCheck,
  IconShieldCheck,
  type TablerIcon,
} from '@tabler/icons-react'
import { useEffect, useId, useRef, useState } from 'react'
import { REVIEW_VERDICTS, VERDICTS, VERDICT_TONES } from '../alertValues.ts'
import { useAlertAction } from '../analyst.ts'
import type { AlertDetail, Verdict } from '../api.ts'
import { formatNumber } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { Bead } from './charts.tsx'
import { GlowButton } from './GlowButton.tsx'

export interface CloseChoice {
  verdict: Verdict
  comment?: string
  // The open alerts like this one are closed with it
  similar: boolean
}

interface CloseMenuProps {
  label: string
  hint: string
  icon?: TablerIcon
  // The verdicts offered, all of them by default
  verdicts?: Verdict[]
  // How many open alerts like this one can be closed with it: the box to tick them shows when there are some
  similarOpen?: number
  // The text of the key that confirms, with or without the alerts like this one
  confirm: (similar: boolean) => string
  pending: boolean
  // done empties the list and closes it, once the action is applied
  onSubmit: (choice: CloseChoice, done: () => void) => void
}

// A key that opens a list under it: the verdict, a note, and whether the open alerts like this one are closed with
// it. It closes an alert, an incident, or confirms that an alert the triage closed was no attack.
export function CloseMenu({ label, hint, icon: Icon = IconCircleCheck, verdicts = VERDICTS, similarOpen = 0, confirm, pending, onSubmit }: CloseMenuProps) {
  const { lang, t } = useI18n()
  const [open, setOpen] = useState(false)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [note, setNote] = useState('')
  const [similar, setSimilar] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const id = useId()

  // The keyboard starts on the first verdict; a click outside or Escape closes the list
  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus()

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function submit() {
    if (!verdict) return
    onSubmit({ verdict, comment: note.trim() || undefined, similar }, () => {
      setOpen(false)
      setVerdict(null)
      setNote('')
      setSimilar(false)
    })
  }

  return (
    <div ref={rootRef} className="action-item">
      <button
        ref={buttonRef}
        type="button"
        className="glow-btn glow-btn-sm toolbar-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={hint}
        onClick={() => setOpen(!open)}
      >
        <Icon size={15} stroke={2} />
        {label}
        <IconChevronDown size={14} stroke={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div ref={menuRef} className="action-menu" role="dialog" aria-label={hint}>
          <div className="section-label" id={`${id}-verdict`}>
            {t.actions.verdict}
          </div>
          <div className="verdict-options" role="radiogroup" aria-labelledby={`${id}-verdict`}>
            {verdicts.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={verdict === option}
                className="menu-item verdict-option"
                onClick={() => setVerdict(option)}
              >
                <Bead tone={VERDICT_TONES[option]} />
                <span className="verdict-text">
                  <span className="verdict-name">{t.verdicts[option]}</span>
                  <span className="verdict-hint">{t.verdictHints[option]}</span>
                </span>
              </button>
            ))}
          </div>

          <label className="section-label" htmlFor={`${id}-note`}>
            {t.actions.note}
          </label>
          <textarea
            id={`${id}-note`}
            className="chat-input action-note"
            rows={2}
            maxLength={2000}
            value={note}
            placeholder={t.actions.notePlaceholder}
            onChange={(event) => setNote(event.target.value)}
          />

          {similarOpen > 0 && (
            <button type="button" role="checkbox" aria-checked={similar} className="check-row" onClick={() => setSimilar(!similar)}>
              <span className="check">{similar && <IconCheck size={12} stroke={3} />}</span>
              <span>
                <span className="block">{t.actions.similar(formatNumber(similarOpen, lang))}</span>
                <span className="block text-[0.72rem] text-text-tertiary">{t.actions.similarHint}</span>
              </span>
            </button>
          )}

          <div className="action-menu-footer">
            <button type="button" className="text-btn" onClick={() => setOpen(false)}>
              {t.actions.cancel}
            </button>
            <GlowButton size="sm" disabled={!verdict || pending} onClick={submit}>
              {pending ? t.actions.working : confirm(similar)}
            </GlowButton>
          </div>
        </div>
      )}
    </div>
  )
}

// The buttons of the page of an alert, on the right of the key back to the list: take the alert, close it with a
// verdict, reopen it, and for a closed alert drawn for a check, confirm that the triage was right to close it.
// What they offer follows the state of the alert (backend/actions.py).
export function AlertActions({ alert }: { alert: AlertDetail }) {
  const { lang, t } = useI18n()
  const action = useAlertAction(alert.id)
  // Drawn for a check, not checked yet
  const toCheck = alert.status === 'closed' && alert.review === 1

  return (
    <div className="alert-actions" role="group" aria-label={t.actions.label}>
      {action.isError && <span className="action-error">{t.actions.failed(action.error.message)}</span>}
      {alert.status === 'new' && (
        <GlowButton
          size="sm"
          className="toolbar-btn"
          title={t.actions.acknowledgeHint}
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'acknowledge' })}
        >
          <IconEyeCheck size={15} stroke={2} />
          {t.actions.acknowledge}
        </GlowButton>
      )}
      {alert.status !== 'closed' && (
        <CloseMenu
          label={t.actions.close}
          hint={t.actions.closeHint}
          similarOpen={alert.similar_open}
          confirm={(similar) => t.actions.confirm(similar ? formatNumber(alert.similar_open + 1, lang) : null)}
          pending={action.isPending}
          onSubmit={(choice, done) => action.mutate({ action: 'close', ...choice }, { onSuccess: done })}
        />
      )}
      {toCheck && (
        <CloseMenu
          label={t.actions.review}
          hint={t.actions.reviewHint}
          icon={IconShieldCheck}
          verdicts={REVIEW_VERDICTS}
          confirm={() => t.actions.confirmReview}
          pending={action.isPending}
          onSubmit={({ verdict, comment }, done) => action.mutate({ action: 'review', verdict, comment }, { onSuccess: done })}
        />
      )}
      {alert.status === 'closed' && (
        <GlowButton
          size="sm"
          className="toolbar-btn"
          // An alert of the check that was an attack is reopened: the triage missed it
          title={toCheck ? t.actions.reopenMissedHint : t.actions.reopenHint}
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'reopen' })}
        >
          <IconArrowBackUp size={15} stroke={2} />
          {t.actions.reopen}
        </GlowButton>
      )}
    </div>
  )
}
