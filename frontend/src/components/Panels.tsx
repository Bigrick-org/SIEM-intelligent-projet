import type { TablerIcon } from '@tabler/icons-react'
import { Fragment, type ReactNode } from 'react'

// A panel with a title in its bar, and what goes on the right of that bar (a legend, a note). id lets a link of the
// page scroll to it; className places it in a grid (the cards of the dashboard).
export function Section({ id, className, title, aside, children }: {
  id?: string
  className?: string
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} className={className ? `panel ${className}` : 'panel'}>
      <div className="panel-header">
        <h3 className="panel-title px-1">{title}</h3>
        {aside && <div className="panel-aside">{aside}</div>}
      </div>
      {children}
    </section>
  )
}

export interface Fact {
  label: string
  value: ReactNode
  // Addresses, ports, identifiers: in the font of the figures
  mono?: boolean
}

// A value longer than this (the address of a page, a header) goes under its name, across the whole section,
// rather than down the narrow column of the values
const LONG_VALUE = 80

// A list of facts: the name on the left, the value on the right. A fact without a value is left out.
export function Facts({ facts }: { facts: Fact[] }) {
  const shown = facts.filter((fact) => fact.value !== null && fact.value !== undefined && fact.value !== '')
  return (
    <dl className="facts">
      {shown.map((fact) => {
        const long = typeof fact.value === 'string' && fact.value.length > LONG_VALUE
        const className = [fact.mono && 'mono', long && 'long'].filter(Boolean).join(' ')
        return (
          <Fragment key={fact.label}>
            <dt>{fact.label}</dt>
            <dd className={className || undefined}>{fact.value}</dd>
          </Fragment>
        )
      })}
    </dl>
  )
}

// What a page shows instead of its content: while it loads, when the API does not answer, when there is nothing
export function PageMessage({ icon: Icon, className = '', children }: { icon: TablerIcon; className?: string; children: ReactNode }) {
  return (
    <section className="panel animate-fade-in flex flex-col items-center gap-3 px-4 py-14 text-center">
      <Icon size={24} stroke={1.5} className={`text-text-tertiary ${className}`} />
      <p className="max-w-sm text-[0.8rem] text-text-secondary">{children}</p>
    </section>
  )
}

// The same, inside a panel that has nothing to show yet
export function Empty({ children }: { children: ReactNode }) {
  return <p className="panel-empty">{children}</p>
}
