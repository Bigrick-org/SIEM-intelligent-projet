import { useQuery } from '@tanstack/react-query'
import { IconPlayerStopFilled, IconSend, IconSparkles, IconX } from '@tabler/icons-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { fetchAssistant, streamChat, type ChatMessage } from '../api.ts'
import { useI18n } from '../i18n.ts'
import { GlowButton } from './GlowButton.tsx'
import { Markdown } from './Markdown.tsx'

// The conversations of this visit, by alert: going back to the list and returning to an alert keeps its conversation
const conversations = new Map<number, ChatMessage[]>()

// The bubble stays open or closed, as it was left, from one alert to the next
let leftOpen = false

// The assistant of the page of an alert, in a bubble: a button in the bottom right corner of the window opens it
// over the page. The model of tier 3 answers; it only sees this alert and changes nothing.
// Both are drawn in <body>: the page of the alert slides in with a transform, and a transformed ancestor would
// hold them to the page instead of the window.
export function AlertChat({ alertId }: { alertId: number }) {
  const { lang, t } = useI18n()
  const status = useQuery({ queryKey: ['assistant'], queryFn: fetchAssistant, refetchInterval: 15000 })
  const [open, setOpen] = useState(leftOpen)
  const [messages, setMessages] = useState<ChatMessage[]>(() => conversations.get(alertId) ?? [])
  const [draft, setDraft] = useState('')
  const [writing, setWriting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // The length limit of the model cut the last answer
  const [cut, setCut] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  // Set when the analyst opens or closes the bubble, so that the focus follows; not when a page opens with it open
  const toggled = useRef(false)
  const id = useId()

  useEffect(() => {
    conversations.set(alertId, messages)
  }, [alertId, messages])

  // An answer still being written is stopped when the page is left. Closing the bubble only hides it: the answer goes on.
  useEffect(() => () => abort.current?.abort(), [])

  // The newest message stays in view, also when the bubble opens again
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, open])

  // Opening the bubble puts the cursor in the question; closing it gives the focus back to its button
  useEffect(() => {
    if (!toggled.current) return
    toggled.current = false
    if (!open) launcher.current?.focus()
    else if (input.current && !input.current.disabled) input.current.focus()
    else panel.current?.focus()
  }, [open])

  // The question takes one line, and the box grows with it up to its highest (index.css), then scrolls.
  // A hidden box measures nothing: it is measured again when the bubble opens.
  useLayoutEffect(() => {
    const box = input.current
    if (!box || box.getClientRects().length === 0) return
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`
  }, [draft, open])

  function show(next: boolean) {
    leftOpen = next
    toggled.current = true
    setOpen(next)
  }

  const available = status.data?.available ?? false
  const unavailableReason = status.isError ? status.error.message : status.data?.error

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
      const truncated = await streamChat(alertId, history, lang, (piece) => {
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

  return createPortal(
    <>
      <button
        ref={launcher}
        type="button"
        className="agent-launcher"
        hidden={open}
        aria-haspopup="dialog"
        aria-label={t.assistant.open}
        title={t.assistant.open}
        onClick={() => show(true)}
      >
        <IconSparkles size={22} stroke={1.75} />
      </button>

      <section
        ref={panel}
        className="panel agent-panel"
        hidden={!open}
        role="dialog"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        onKeyDown={(event) => event.key === 'Escape' && show(false)}
      >
        <div className="panel-header">
          <IconSparkles size={18} stroke={1.75} className="agent-icon" />
          <h3 id={`${id}-title`} className="panel-title">
            {t.assistant.title}
          </h3>
          {status.data?.tier3_model && (
            <span className="min-w-0 flex-1 truncate px-1 text-right font-mono text-[0.68rem] text-text-tertiary">
              {t.assistant.model(status.data.tier3_model)}
            </span>
          )}
          <GlowButton
            size="sm"
            className="glow-btn-icon ml-auto"
            onClick={() => show(false)}
            aria-label={t.assistant.close}
            title={t.assistant.close}
          >
            <IconX size={14} stroke={2} />
          </GlowButton>
        </div>

        <div ref={log} className="chat-log" aria-live="polite">
          {messages.length === 0 &&
            (available || status.isPending ? (
              <p className="chat-hint">
                {t.assistant.hint}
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
    </>,
    document.body,
  )
}
