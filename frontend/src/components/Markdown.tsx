import type { ReactNode } from 'react'

// The Markdown that the assistant writes (backend/assistant.py), drawn as React elements: paragraphs, lists (nested,
// bulleted or numbered), code blocks, **bold**, *italics* and `code`. A heading becomes a bold paragraph.
// No HTML of the answer is ever inserted: the model may repeat text an attacker put in the traffic.
// It also reads an answer that is still being written: a mark not yet closed shows as it is.

interface ListItem {
  ordered: boolean
  text: string
  children: ListItem[]
}

const LIST_ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/
const FENCE = /^\s*```/
const HEADING = /^\s*#{1,6}\s+(.*)$/
// **bold**, `code`, *italics*. Underscores are left alone: field names such as src_ip are full of them.
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g

function indentOf(spaces: string) {
  return spaces.replaceAll('\t', '    ').length
}

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{inline(part.slice(2, -2))}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>
    return part
  })
}

// Items one under the other; a deeper indent makes the item a child of the one above
function nest(entries: { indent: number; item: ListItem }[]) {
  const root: ListItem[] = []
  const levels = [{ indent: entries[0].indent, items: root }]
  for (const { indent, item } of entries) {
    while (levels.length > 1 && indent < levels[levels.length - 1].indent) levels.pop()
    let level = levels[levels.length - 1]
    if (indent > level.indent && level.items.length > 0) {
      level = { indent, items: level.items[level.items.length - 1].children }
      levels.push(level)
    }
    level.items.push(item)
  }
  return root
}

function List({ items }: { items: ListItem[] }) {
  const children = items.map((item, index) => (
    <li key={index}>
      {inline(item.text)}
      {item.children.length > 0 && <List items={item.children} />}
    </li>
  ))
  return items[0].ordered ? <ol>{children}</ol> : <ul>{children}</ul>
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index++
    } else if (FENCE.test(line)) {
      const code: string[] = []
      index++
      while (index < lines.length && !FENCE.test(lines[index])) code.push(lines[index++])
      index++
      blocks.push(<pre key={blocks.length}>{code.join('\n')}</pre>)
    } else if (LIST_ITEM.test(line)) {
      const entries: { indent: number; item: ListItem }[] = []
      while (index < lines.length) {
        const match = LIST_ITEM.exec(lines[index])
        if (match) {
          entries.push({ indent: indentOf(match[1]), item: { ordered: /\d/.test(match[2]), text: match[3], children: [] } })
        } else if (lines[index].trim() && /^\s/.test(lines[index])) {
          // An indented line under an item carries on its text
          entries[entries.length - 1].item.text += ' ' + lines[index].trim()
        } else {
          break
        }
        index++
      }
      blocks.push(<List key={blocks.length} items={nest(entries)} />)
    } else {
      const heading = HEADING.exec(line)
      if (heading) {
        blocks.push(<p key={blocks.length}><strong>{inline(heading[1])}</strong></p>)
        index++
        continue
      }
      // A paragraph runs to the next empty line, list, code block or heading; its line breaks are kept
      const paragraph: string[] = []
      while (index < lines.length && lines[index].trim() && !LIST_ITEM.test(lines[index]) && !FENCE.test(lines[index]) && !HEADING.test(lines[index])) {
        paragraph.push(lines[index++].trim())
      }
      blocks.push(
        <p key={blocks.length}>
          {paragraph.map((part, at) => (
            <span key={at}>
              {at > 0 && <br />}
              {inline(part)}
            </span>
          ))}
        </p>,
      )
    }
  }
  return <div className="markdown">{blocks}</div>
}
