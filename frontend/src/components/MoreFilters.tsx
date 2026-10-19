import { IconAdjustmentsHorizontal, IconCheck, IconChevronDown } from '@tabler/icons-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ALERT_SORTS, MIN_CONFIDENCES, TRIAGE_OUTCOMES } from '../alertValues.ts'
import type { AlertFilters } from '../api.ts'
import { ATTACK_TECHNIQUES } from '../attackTactics.ts'
import { attackName, formatShare } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { GlowButton } from './GlowButton.tsx'

// The keys of the filters this button sets; the others are the chips of the bar
const KEYS = ['sort', 'triage', 'attack', 'address', 'port', 'since', 'until', 'min_confidence'] as const

// An address, IPv4 or IPv6, as the API accepts it
const ADDRESS = /^[0-9A-Fa-f:.]{2,45}$/

// What the panel is being set to, as the fields hold it, before it is applied
interface Draft {
  sort: NonNullable<AlertFilters['sort']>
  triage: AlertFilters['triage']
  attack: string
  address: string
  port: string
  since: string
  until: string
  minConfidence: number | undefined
}

// A moment as a field of date and time holds it: in the time zone of the browser, to the minute
function toField(iso: string | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function draftOf(filters: AlertFilters): Draft {
  return {
    sort: filters.sort ?? 'recent',
    triage: filters.triage,
    attack: filters.attack ?? '',
    address: filters.address ?? '',
    port: filters.port === undefined ? '' : String(filters.port),
    since: toField(filters.since),
    until: toField(filters.until),
    minConfidence: filters.min_confidence,
  }
}

// How many of its filters are set, the order counting when it is not the newest first
function moreFiltersCount(filters: AlertFilters) {
  return KEYS.filter((key) => filters[key] !== undefined && !(key === 'sort' && filters.sort === 'recent')).length
}

interface MoreFiltersProps {
  filters: AlertFilters
  onChange: (filters: AlertFilters) => void
  open: boolean
  onOpenChange: (key: string | null) => void
}

// The order of the list and the finer filters of the alerts, behind one button of the bar: they are chosen together
// in its panel, then applied (styles are in index.css, .more-filters)
export function MoreFilters({ filters, onChange, open, onOpenChange }: MoreFiltersProps) {
  const { lang, t } = useI18n()
  const m = t.moreFilters
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState(() => draftOf(filters))
  const count = moreFiltersCount(filters)
  const addressValid = !draft.address.trim() || ADDRESS.test(draft.address.trim())
  const portValue = draft.port.trim() === '' ? undefined : Number(draft.port)
  const portValid = portValue === undefined || (Number.isInteger(portValue) && portValue >= 0 && portValue <= 65535)

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, onOpenChange])

  function close() {
    onOpenChange(null)
    buttonRef.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') close()
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    if (!addressValid || !portValid) return
    const next: AlertFilters = { ...filters }
    for (const key of KEYS) delete next[key]
    onChange({
      ...next,
      sort: draft.sort === 'recent' ? undefined : draft.sort,
      triage: draft.triage,
      attack: draft.attack || undefined,
      address: draft.address.trim() || undefined,
      port: portValue,
      since: draft.since ? new Date(draft.since).toISOString() : undefined,
      until: draft.until ? new Date(draft.until).toISOString() : undefined,
      min_confidence: draft.minConfidence,
    })
    close()
  }

  // A choice among a few values, one under the other: the one chosen is a key of blue glass
  function choice<T extends string | undefined>(value: T, current: T, label: string, onPick: (value: T) => void) {
    const checked = value === current
    return (
      <button key={value ?? ''} type="button" role="radio" aria-checked={checked} className="menu-item" onClick={() => onPick(value)}>
        <span className="truncate">{label}</span>
        <IconCheck size={14} stroke={2} className={checked ? '' : 'invisible'} />
      </button>
    )
  }

  return (
    <div ref={rootRef} className="filter-item">
      <button
        ref={buttonRef}
        type="button"
        className="filter-chip"
        data-active={count ? 'true' : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setDraft(draftOf(filters))
          onOpenChange(open ? null : 'more')
        }}
      >
        <IconAdjustmentsHorizontal size={14} stroke={1.75} />
        <span>
          {m.button}
          {count > 0 && (
            <>
              {t.filterSeparator}
              <strong>{count}</strong>
            </>
          )}
        </span>
        <IconChevronDown size={14} stroke={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <form ref={panelRef} className="filter-menu more-filters" role="dialog" aria-label={m.title} onSubmit={apply} onKeyDown={onKeyDown}>
          <div className="more-filters-columns">
            <div>
              <div className="section-label">{m.sort}</div>
              <div role="radiogroup" aria-label={m.sort} className="more-filters-choices">
                {ALERT_SORTS.map((sort) => choice(sort, draft.sort, m.sorts[sort], (value) => setDraft((current) => ({ ...current, sort: value }))))}
              </div>
              <div className="section-label">{m.triage}</div>
              <div role="radiogroup" aria-label={m.triage} className="more-filters-choices">
                {choice(undefined, draft.triage, m.allTriage, () => setDraft((current) => ({ ...current, triage: undefined })))}
                {TRIAGE_OUTCOMES.map((outcome) =>
                  choice<AlertFilters['triage']>(outcome, draft.triage, m.triageOutcomes[outcome], (value) => setDraft((current) => ({ ...current, triage: value }))),
                )}
              </div>
            </div>

            <div>
              <label className="more-filters-field">
                <span className="section-label">{m.attack}</span>
                <select className="settings-input" value={draft.attack} onChange={(event) => setDraft((current) => ({ ...current, attack: event.target.value }))}>
                  <option value="">{m.allAttacks}</option>
                  {Object.keys(ATTACK_TECHNIQUES)
                    .sort((a, b) => attackName(a, lang).localeCompare(attackName(b, lang), lang))
                    .map((attack) => (
                      <option key={attack} value={attack}>{attackName(attack, lang)}</option>
                    ))}
                </select>
              </label>
              <label className="more-filters-field">
                <span className="section-label">{m.address}</span>
                <input
                  className="settings-input font-mono"
                  value={draft.address}
                  placeholder={m.addressPlaceholder}
                  aria-invalid={!addressValid}
                  spellCheck={false}
                  onChange={(event) => setDraft((current) => ({ ...current, address: event.target.value }))}
                />
                {!addressValid && <span className="more-filters-error">{m.addressInvalid}</span>}
              </label>
              <label className="more-filters-field">
                <span className="section-label">{m.port}</span>
                <input
                  className="settings-input font-mono"
                  inputMode="numeric"
                  value={draft.port}
                  placeholder={m.portPlaceholder}
                  aria-invalid={!portValid}
                  onChange={(event) => setDraft((current) => ({ ...current, port: event.target.value }))}
                />
                {!portValid && <span className="more-filters-error">{m.portInvalid}</span>}
              </label>
              <div className="more-filters-field">
                <span className="section-label">{m.period}</span>
                <div className="more-filters-period">
                  <label>
                    <span className="more-filters-sub">{m.since}</span>
                    <input type="datetime-local" className="settings-input" value={draft.since} onChange={(event) => setDraft((current) => ({ ...current, since: event.target.value }))} />
                  </label>
                  <label>
                    <span className="more-filters-sub">{m.until}</span>
                    <input type="datetime-local" className="settings-input" value={draft.until} onChange={(event) => setDraft((current) => ({ ...current, until: event.target.value }))} />
                  </label>
                </div>
              </div>
              <div className="more-filters-field">
                <span className="section-label">{m.confidence}</span>
                <div className="segmented" role="radiogroup" aria-label={m.confidence}>
                  {[undefined, ...MIN_CONFIDENCES].map((value) => (
                    <button
                      key={value ?? 'any'}
                      type="button"
                      role="radio"
                      aria-checked={draft.minConfidence === value}
                      onClick={() => setDraft((current) => ({ ...current, minConfidence: value }))}
                    >
                      {value === undefined ? m.anyConfidence : formatShare(value, lang)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="more-filters-footer">
            <button type="button" className="text-btn" onClick={() => setDraft(draftOf({}))}>{m.clear}</button>
            <GlowButton type="submit" size="sm" disabled={!addressValid || !portValid}>{m.apply}</GlowButton>
          </div>
        </form>
      )}
    </div>
  )
}
