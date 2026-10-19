import { useQuery } from '@tanstack/react-query'
import { IconPlayerStopFilled, IconSend, IconSparkles, IconX } from '@tabler/icons-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { fetchAssistant, streamChat, type ChatMessage, type ChatScope } from '../api.ts'
import { scopeKey } from '../assistant.ts'
import { useI18n, type Messages } from '../i18n.ts'
import { GlowButton } from './GlowButton.tsx'
import { Markdown } from './Markdown.tsx'

// The conversations of this visit, by scope: going to another page and back keeps the conversation of each
const conversations = new Map<string, ChatMessage[]>()

interface AssistantProps {
  // What the analyst is looking at (assistant.ts)
  scope: ChatScope
  open: boolean
  onClose: () => void
}

// What the assistant is asked about, as the hint and the panel name it
function aboutOf(t: Messages, scope: ChatScope) {
  const about = t.assistant.about
  switch (scope.page) {
    case 'alert':
      return about.alert(scope.id ?? 0)
    case 'incident':
      return about.incident(scope.id ?? 0)
    case 'report':
      return about.report(scope.id ?? 0)
    default:
      return about[scope.page]
  }
}

function capitalized(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// The assistant, in a column docked to the right edge of the window, beside the page: it takes its own width, so
// it never covers the page. The key at the bottom of the menu opens it. The model of tier 3 answers about what the
// page shows (backend/assistant_scopes.py); it only sees that and changes nothing. Mounted again for each scope
// (its key in App.tsx), so that its state starts from the conversation of that scope.
export function Assistant({ scope, open, onClose }: AssistantProps) {
  const { lang, t } = useI18n()
  const key = scopeKey(scope)
  const status = useQuery({ queryKey: ['assistant'], queryFn: fetchAssistant, refetchInterval: 15000, enabled: open })
  const [messages, setMessages] = useState<ChatMessage[]>(() => conversations.get(key) ?? [])
  const [draft, setDraft] = useState('')
  const [writing, setWriting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // The length limit of the model cut the last answer
  const [cut, setCut] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  useEffect(() => {
    conversations.set(key, messages)
  }, [key, messages])

  // An answer still being written is stopped when the page is left. Closing the column only hides it: the answer goes on.
  useEffect(() => () => abort.current?.abort(), [])

  // The newest message stays in view, also when the column opens again
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, open])

  // Opening the column puts the cursor in the question
  useEffect(() => {
    if (!open) return
    if (input.current && !input.current.disabled) input.current.focus()
    else panel.current?.focus()
  }, [open])

  // The question takes one line, and the box grows with it up to its highest (index.css), then scrolls.
  // A hidden box measures nothing: it is measured again when the column opens.
  useLayoutEffect(() => {
    const box = input.current
    if (!box || box.getClientRects().length === 0) return
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`
  }, [draft, open])

  // Closing gives the focus back to the key of the menu that opens the assistant
  function close() {
    onClose()
    document.querySelector<HTMLElement>('[data-assistant-toggle]')?.focus()
  }

  const available = status.data?.available ?? false
  const unavailableReason = status.isError ? status.error.message : status.data?.error
  const about = aboutOf(t, scope)

  async function send() {
    const question = draft.trim()
    if (!question || writing) return
    const history: ChatMessage[] = [...messages, { role: 'user', content: question }]
    setMessages([...history, { role: 'assistant', content: '' }])
    setDraft('')
    setFailure(null)
    setCut(false)
    setWriting(true)
    const controller = new AbortController()
    abort.current = controller
    try {
      const truncated = await streamChat(scope, history, lang, (piece) => {
        setMessages((current) => {
          const last = current[current.length - 1]
          return [...current.slice(0, -1), { ...last, content: last.content + piece }]
        })
      }, controller.signal)
      setCut(truncated)
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      setWriting(false)
      // An answer that never started is not kept in the conversation
      setMessages((current) => (current[current.length - 1]?.content ? current : current.slice(0, -1)))
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  return (
    <aside className="assistant-dock" hidden={!open} aria-label={t.assistant.title}>
      <section
        ref={panel}
        className="panel agent-panel"
        role="dialog"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        onKeyDown={(event) => event.key === 'Escape' && close()}
      >
        <div className="panel-header">
          <IconSparkles size={18} stroke={1.75} className="agent-icon" />
          <h3 id={`${id}-title`} className="panel-title">
            {t.assistant.title}
          </h3>
          <GlowButton size="sm" className="glow-btn-icon ml-auto" onClick={close} aria-label={t.assistant.close} title={t.assistant.close}>
            <IconX size={14} stroke={2} />
          </GlowButton>
        </div>
        <p className="agent-about">
          <span className="min-w-0 truncate" title={about}>
            {capitalized(about)}
          </span>
          {status.data?.tier3_model && <span className="model">{t.assistant.model(status.data.tier3_model)}</span>}
        </p>

        <div ref={log} className="chat-log" aria-live="polite">
          {messages.length === 0 &&
            (available || status.isPending ? (
              <p className="chat-hint">
                {t.assistant.hint(about)}
                <span className="chat-keys">{t.assistant.keys}</span>
              </p>
            ) : (
              <p className="chat-hint">{t.assistant.unavailable(unavailableReason ?? '')}</p>
            ))}
          {messages.map((message, index) => (
            <div key={index} className="chat-message" data-role={message.role}>
              {!message.content ? t.assistant.writing : message.role === 'assistant' ? <Markdown text={message.content} /> : message.content}
            </div>
          ))}
          {cut && <p className="chat-hint">{t.assistant.truncated}</p>}
          {failure && <p className="chat-hint chat-failure">{t.assistant.failed(failure)}</p>}
        </div>

        <div className="panel-footer chat-form">
          <textarea
            ref={input}
            className="chat-input"
            rows={1}
            value={draft}
            placeholder={t.assistant.placeholder}
            disabled={!available}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
          {writing ? (
            <GlowButton onClick={() => abort.current?.abort()} aria-label={t.assistant.stop} title={t.assistant.stop}>
              <IconPlayerStopFilled size={14} />
            </GlowButton>
          ) : (
            <GlowButton onClick={() => void send()} disabled={!available || !draft.trim()} aria-label={t.assistant.send} title={t.assistant.send}>
              <IconSend size={15} stroke={1.75} />
            </GlowButton>
          )}
        </div>
      </section>
    </aside>
  )
}
