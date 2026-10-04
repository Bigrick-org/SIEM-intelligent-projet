import { IconCheck, IconChevronDown, IconFilterX } from '@tabler/icons-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { SEVERITIES, STATUSES, STATUS_ICONS } from '../alertValues.ts'
import { countOf, type AlertFilters, type Stats } from '../api.ts'
import { useI18n } from '../i18n.ts'

type FilterKey = keyof AlertFilters

interface Option {
  value: string
  label: string
  count: number | undefined
  // Drawn before the label: the severity dot or the status icon
  mark?: ReactNode
}

interface FilterChipProps {
  filterKey: FilterKey
  label: string
  // Shown when the filter keeps every alert
  allLabel: string
  total: number | undefined
  value: string | undefined
  options: Option[]
  open: boolean
  onOpenChange: (key: FilterKey | null) => void
  onSelect: (value: string | undefined) => void
}

// One filter: a button that reads "Sévérité : Toutes" and opens the list of its values
function FilterChip({ filterKey, label, allLabel, total, value, options, open, onOpenChange, onSelect }: FilterChipProps) {
  const { t } = useI18n()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const selected = options.find((option) => option.value === value)
  const menuId = `filter-menu-${filterKey}`

  useEffect(() => {
    if (!open) return

    // The keyboard starts on the selected value, or on the first one
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
    const start = items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0]
    start?.focus()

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

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
    const index = items.indexOf(document.activeElement as HTMLElement)
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }
    if (event.key in moves) {
      event.preventDefault()
      items[moves[event.key]].focus()
    } else if (event.key === 'Escape') {
      close()
    } else if (event.key === 'Tab') {
      // The focus moves on to the next control, so the list has no reason to stay open
      onOpenChange(null)
    }
  }

  function renderOption(optionValue: string | undefined, optionLabel: string, count: number | undefined, mark?: ReactNode) {
    const checked = optionValue === value
    return (
      <button
        key={optionValue ?? ''}
        type="button"
        role="menuitemradio"
        aria-checked={checked}
        className="menu-item"
        onClick={() => {
          onSelect(optionValue)
          close()
        }}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {mark}
          <span className="truncate">{optionLabel}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="menu-count">{count ?? '–'}</span>
          <IconCheck size={14} stroke={2} className={checked ? '' : 'invisible'} />
        </span>
      </button>
    )
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="filter-chip"
        data-active={selected ? 'true' : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => onOpenChange(open ? null : filterKey)}
      >
        <span>
          {label}
          {t.filterSeparator}
          <strong>{selected?.label ?? allLabel}</strong>
        </span>
        <IconChevronDown size={14} stroke={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div ref={menuRef} id={menuId} className="filter-menu" role="menu" aria-label={label} onKeyDown={onMenuKeyDown}>
          {renderOption(undefined, allLabel, total)}
          {options.map((option) => renderOption(option.value, option.label, option.count, option.mark))}
        </div>
      )}
    </div>
  )
}

interface FilterBarProps {
  stats: Stats | undefined
  filters: AlertFilters
  onChange: (filters: AlertFilters) => void
}

// The filters of the alerts table, shown above it. Each one takes a single value.
export function FilterBar({ stats, filters, onChange }: FilterBarProps) {
  const { t } = useI18n()
  // The filter whose list is open, if any: only one list is open at a time
  const [openFilter, setOpenFilter] = useState<FilterKey | null>(null)
  const hasFilters = Object.values(filters).some((value) => value !== undefined)

  // The values come from the lists below, so each one is valid for its filter
  function select(key: FilterKey, value: string | undefined) {
    onChange({ ...filters, [key]: value } as AlertFilters)
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" role="group" aria-label={t.filters}>
      <FilterChip
        filterKey="severity"
        label={t.filterSeverity}
        allLabel={t.allSeverities}
        total={stats?.total}
        value={filters.severity}
        options={SEVERITIES.map((severity) => ({
          value: severity,
          label: t.severity[severity],
          count: stats && countOf(stats.by_severity, severity),
          mark: <span className="severity-dot" style={{ '--tone': `var(--severity-${severity})` } as CSSProperties} />,
        }))}
        open={openFilter === 'severity'}
        onOpenChange={setOpenFilter}
        onSelect={(value) => select('severity', value)}
      />
      <FilterChip
        filterKey="status"
        label={t.filterStatus}
        allLabel={t.allStatuses}
        total={stats?.total}
        value={filters.status}
        options={STATUSES.map((status) => {
          const Icon = STATUS_ICONS[status]
          return {
            value: status,
            label: t.status[status],
            count: stats && countOf(stats.by_status, status),
            mark: <Icon size={15} stroke={1.75} className="shrink-0" />,
          }
        })}
        open={openFilter === 'status'}
        onOpenChange={setOpenFilter}
        onSelect={(value) => select('status', value)}
      />
      <FilterChip
        filterKey="attack_type"
        label={t.filterAttackType}
        allLabel={t.allAttackTypes}
        total={stats?.total}
        value={filters.attack_type}
        // The names of the attacks come from the data set and are the same in every language
        options={(stats?.by_attack_type ?? []).map((type) => ({ value: type.name, label: type.name, count: type.count }))}
        open={openFilter === 'attack_type'}
        onOpenChange={setOpenFilter}
        onSelect={(value) => select('attack_type', value)}
      />

      {hasFilters && (
        <button type="button" className="text-btn ml-auto" onClick={() => onChange({})}>
          <IconFilterX size={14} stroke={1.75} />
          {t.reset}
        </button>
      )}
    </div>
  )
}
