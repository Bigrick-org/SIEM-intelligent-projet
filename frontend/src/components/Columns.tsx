import { Children, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

// Beyond this many ways of arranging the children, they are placed one at a time instead
const MOST_WAYS = 20000

// Which children go in which column. The first ones start a column each, side by side at the top. The others go
// where the tallest column comes out as short as it can be, so that the columns end close to each other; when there
// are too many ways to compare, each one goes under the column that is shortest so far.
function arrange(heights: number[], count: number, gap: number): number[][] {
  if (heights.length === 0) return []
  const columns = Array.from({ length: count }, (_, column) => [column])
  if (heights.length <= count) return columns
  const place = (columnOf: (index: number, bottoms: number[]) => number) => {
    const bottoms = heights.slice(0, count)
    const chosen: number[] = []
    for (let index = count; index < heights.length; index++) {
      const column = columnOf(index, bottoms)
      chosen.push(column)
      bottoms[column] += gap + heights[index]
    }
    return { chosen, tallest: Math.max(...bottoms) }
  }
  let best = place((_, bottoms) => bottoms.indexOf(Math.min(...bottoms)))
  const ways = count ** (heights.length - count)
  if (ways <= MOST_WAYS) {
    for (let way = 0; way < ways; way++) {
      const candidate = place((index) => Math.floor(way / count ** (index - count)) % count)
      if (candidate.tallest < best.tallest - 0.5) best = candidate
    }
  }
  best.chosen.forEach((column, offset) => columns[column].push(count + offset))
  return columns
}

// Lays its children out side by side, in as many columns as the width allows (none narrower than minWidth).
// The columns end on one line: the last child of each one reaches down to the bottom of the tallest (index.css).
// A child is never split between two columns. The children are measured once drawn, at their own height, so they
// move when their height or the width changes.
export function Columns({ minWidth, gap, children }: { minWidth: number; gap: number; children: ReactNode }) {
  const items = Children.toArray(children)
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [heights, setHeights] = useState<number[]>([])
  const count = Math.max(1, Math.min(items.length, Math.floor((width + gap) / (minWidth + gap))))
  const columns = arrange(items.map((_, index) => heights[index] ?? 0), count, gap)

  // Measured before the page is painted, so the first frame already has its columns. While they are measured,
  // the last children are not stretched.
  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => {
      element.classList.add('measuring')
      const nextHeights = [...element.querySelectorAll<HTMLElement>('[data-column-item]')]
        .sort((a, b) => Number(a.dataset.columnItem) - Number(b.dataset.columnItem))
        .map((item) => item.offsetHeight)
      element.classList.remove('measuring')
      const nextWidth = element.clientWidth
      setWidth((current) => (current === nextWidth ? current : nextWidth))
      setHeights((current) =>
        current.length === nextHeights.length && current.every((height, index) => height === nextHeights[index]) ? current : nextHeights,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    element.querySelectorAll('[data-column-item]').forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  })

  return (
    <div ref={frame} className="masonry" style={{ '--columns': count, '--gap': `${gap}px` } as CSSProperties}>
      {columns.map((indexes, column) => (
        <div key={column} className="masonry-column">
          {indexes.map((index) => (
            <div key={index} data-column-item={index}>
              {items[index]}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
