import { useId, type CSSProperties, type ReactNode } from 'react'

// The charts of the dashboard, of the detection page and of an incident. They are drawn with the materials of the
// rest of the interface: a track cut into the panel, and in it a bar of coloured glass (index.css, "Charts").
// A tone is a CSS colour, usually a --chart-* or --severity-* token, so each theme has its own.

type Tone = string

const toneStyle = (tone: Tone, extra: CSSProperties = {}) => ({ '--fill': tone, ...extra }) as CSSProperties

// A glass bead in a colour, as the severity of an alert
export function Bead({ tone }: { tone: Tone }) {
  return <span className="severity-dot" style={{ '--tone': tone } as CSSProperties} />
}

// The width of a bar: a share of the track, never thinner than a sliver when there is something to show
function barWidth(value: number, largest: number) {
  if (value <= 0) return '0'
  return `max(3px, ${(value / Math.max(largest, 1)) * 100}%)`
}

export interface Bar {
  key: string
  label: ReactNode
  value: number
  tone: Tone
  // Addresses and identifiers: in the font of the figures
  mono?: boolean
  hint?: string
}

// One bar per entry, under one another, the largest as long as its track, or a share of a whole (of) when the bars
// are its parts. Side by side, the label, the bar and the value; stacked (the cards of the dashboard), the label and
// the value on one line over a bar as wide as the panel.
export function BarList({ bars, format, of, stacked = false }: {
  bars: Bar[]
  format: (value: number) => ReactNode
  of?: number
  stacked?: boolean
}) {
  const largest = of ?? Math.max(1, ...bars.map((bar) => bar.value))
  return (
    <ul className={stacked ? 'bar-list stacked' : 'bar-list'}>
      {bars.map((bar) => (
        <li key={bar.key} title={bar.hint}>
          <span className={bar.mono ? 'bar-label mono' : 'bar-label'}>{bar.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={toneStyle(bar.tone, { width: barWidth(bar.value, largest) })} />
          </span>
          <span className="bar-value">{format(bar.value)}</span>
        </li>
      ))}
    </ul>
  )
}

// What each colour of a chart stands for
export function Legend({ items }: { items: { key: string; label: string; tone: Tone }[] }) {
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.key}>
          <span className="legend-swatch" style={toneStyle(item.tone)} />
          {item.label}
        </li>
      ))}
    </ul>
  )
}

// The top of the scale: the largest value rounded up to a number that reads well (2 000, 2 500, 3 000, 4 000…)
function scaleTop(largest: number) {
  if (largest <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(largest))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * magnitude >= largest) ?? 10
  return step * magnitude
}

export interface HourColumn {
  key: string
  // The tooltip: when, and what the column holds
  title: string
  // From the bottom up
  parts: { key: string; tone: Tone; value: number }[]
}

// The lines of a scale, at its top and at its middle, each with its value on the left of the plot
function ScaleLines({ top, format }: { top: number; format: (value: number) => string }) {
  return [1, 0.5].map((level) => (
    <span key={level} className="hour-chart-line" style={{ bottom: `${level * 100}%` }}>
      <span>{format(top * level)}</span>
    </span>
  ))
}

// Under a chart of the hours, the labels of the axis, at the column where each one starts
function HourAxis({ axis, count }: { axis: { index: number; label: string }[]; count: number }) {
  return (
    <div className="hour-chart-axis">
      {axis.map((tick) => (
        <span key={tick.index} style={{ left: `${(tick.index / Math.max(count, 1)) * 100}%` }}>
          {tick.label}
        </span>
      ))}
    </div>
  )
}

// Columns side by side, one per hour, each made of its parts stacked from the bottom.
// Under them, the labels of the axis, at the column where each one starts.
export function HourChart({ columns, axis, format }: {
  columns: HourColumn[]
  axis: { index: number; label: string }[]
  format: (value: number) => string
}) {
  const top = scaleTop(Math.max(0, ...columns.map((column) => column.parts.reduce((sum, part) => sum + part.value, 0))))
  return (
    <div className="hour-chart">
      <div className="hour-chart-plot">
        <ScaleLines top={top} format={format} />
        <div className="hour-chart-columns">
          {columns.map((column) => (
            <div key={column.key} className="hour-column" title={column.title}>
              {column.parts.map((part) =>
                part.value > 0 ? (
                  <span key={part.key} style={toneStyle(part.tone, { height: `${(part.value / top) * 100}%` })} />
                ) : null,
              )}
            </div>
          ))}
        </div>
      </div>
      <HourAxis axis={axis} count={columns.length} />
    </div>
  )
}

export interface LineSeries {
  key: string
  tone: Tone
  // One value per hour, in the order of the hours
  values: number[]
}

// The height of the drawing of the lines: its width is the number of hours, and the browser stretches it to the plot
const LINE_HEIGHT = 100

// Lines over the hours, on the plot, the scale and the axis of HourChart: one point per hour, in the middle of its
// column. Each hour is a strip that shows, in its tooltip, when it is and what each line holds (titles).
export function LineChart({ series, titles, axis, format }: {
  series: LineSeries[]
  titles: string[]
  axis: { index: number; label: string }[]
  format: (value: number) => string
}) {
  const top = scaleTop(Math.max(0, ...series.flatMap((line) => line.values)))
  const y = (value: number) => LINE_HEIGHT - (value / top) * LINE_HEIGHT
  return (
    <div className="hour-chart">
      <div className="hour-chart-plot">
        <ScaleLines top={top} format={format} />
        <svg
          className="line-chart"
          viewBox={`0 0 ${Math.max(titles.length, 1)} ${LINE_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {series.map((line) => {
            const points = line.values.map((value, index) => `${index + 0.5},${y(value)}`).join(' ')
            return (
              <g key={line.key}>
                <polyline className="line-chart-line" style={{ stroke: line.tone }} points={points} />
                <polyline className="line-chart-shine" points={points} />
              </g>
            )
          })}
        </svg>
        <div className="hour-chart-columns">
          {titles.map((title, index) => (
            <div key={index} className="hour-column" title={title} />
          ))}
        </div>
      </div>
      <HourAxis axis={axis} count={titles.length} />
    </div>
  )
}

export interface Column {
  key: string
  // Under the column
  label: string
  value: number
  // On its cap, already written
  display: string
  tone: Tone
  title?: string
}

// A few wide columns side by side (the days of the traffic), each with its value on its cap and its name under it,
// on a scale with two lines. A chart of shares has its top at 1 (100 %).
export function ColumnChart({ columns, format, top }: {
  columns: Column[]
  format: (value: number) => string
  top?: number
}) {
  const scale = top ?? scaleTop(Math.max(0, ...columns.map((column) => column.value)))
  return (
    <div className="column-chart">
      <div className="hour-chart-plot">
        <ScaleLines top={scale} format={format} />
        <div className="column-chart-columns">
          {columns.map((column) => (
            <div key={column.key} className="column-slot" title={column.title}>
              <span className="column-track">
                <span className="column-value" style={{ bottom: `calc(${(column.value / scale) * 100}% + 5px)` }}>
                  {column.display}
                </span>
                <span className="column-fill" style={toneStyle(column.tone, { height: `${(column.value / scale) * 100}%` })} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="column-chart-labels">
        {columns.map((column) => (
          <span key={column.key}>{column.label}</span>
        ))}
      </div>
    </div>
  )
}

// The radius of the ring and its thickness, in a drawing 100 wide; the gap of the panel between two parts
const RING_RADIUS = 42
const RING_WIDTH = 10
const RING_GAP = 1.2

// The parts of a whole on a ring, from the top, clockwise, each in its colour of glass, the panel showing between two
// of them; in its middle what they add up to (children)
export function Donut({ parts, label, children }: {
  parts: { key: string; tone: Tone; value: number; title?: string }[]
  label: string
  children: ReactNode
}) {
  const sheen = useId()
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const circumference = 2 * Math.PI * RING_RADIUS
  const shown = parts.filter((part) => part.value > 0)
  let start = 0
  return (
    <div className="donut" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.26" />
            <stop offset="0.48" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="0.52" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.14" />
          </linearGradient>
        </defs>
        <filter id={`${sheen}-shadow`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.6" stdDeviation="0.4" floodColor="#000000" floodOpacity="0.55" />
        </filter>
        <g transform="rotate(-90 50 50)">
          <circle className="donut-track" cx="50" cy="50" r={RING_RADIUS} strokeWidth={RING_WIDTH} />
          <g filter={`url(#${sheen}-shadow)`}>
          {total > 0 && shown.map((part) => {
          const length = (part.value / total) * circumference
          const gap = shown.length > 1 ? Math.min(RING_GAP, length / 2) : 0
          const offset = start
          start += length
          return (
            <circle
              key={part.key}
              className="donut-part"
              cx="50"
              cy="50"
              r={RING_RADIUS}
              strokeWidth={RING_WIDTH}
              strokeDasharray={`${length - gap} ${circumference - length + gap}`}
              strokeDashoffset={-offset}
              style={{ stroke: part.tone }}
            >
              {part.title && <title>{part.title}</title>}
            </circle>
          )
          })}
          </g>
        </g>
        <circle cx="50" cy="50" r={RING_RADIUS} strokeWidth={RING_WIDTH} fill="none" stroke={`url(#${sheen})`} pointerEvents="none" />
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  )
}

// A thin track with one coloured share in it, as under a figure
export function ShareBar({ fraction, tone }: { fraction: number; tone: Tone }) {
  return (
    <span className="bar-track share-bar">
      <span className="bar-fill" style={toneStyle(tone, { width: barWidth(fraction, 1) })} />
    </span>
  )
}

// One track split in coloured parts, as the severities of the escalated alerts. The parts fill the track, or their
// share of a whole (of), the rest of the track left empty.
export function SplitBar({ parts, of }: { parts: { key: string; tone: Tone; value: number; title?: string }[]; of?: number }) {
  const total = of ?? parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <span className="bar-track split-bar">
      {parts.map((part) =>
        part.value > 0 ? (
          <span
            key={part.key}
            className="bar-fill"
            title={part.title}
            style={toneStyle(part.tone, { width: `${(part.value / Math.max(total, 1)) * 100}%` })}
          />
        ) : null,
      )}
    </span>
  )
}
