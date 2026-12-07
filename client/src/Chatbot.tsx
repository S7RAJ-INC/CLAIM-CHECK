import { useEffect, useRef, useState, type FormEvent } from 'react'
import { chatWithAssistant, type ChatTurn } from './api'

export default function Chatbot() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatTurn[]>([])
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const messageList = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && messageList.current) {
      messageList.current.scrollTo({
        top: messageList.current.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [busy, messages, open])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = prompt.trim()
    if (!question || busy) return

    const conversation: ChatTurn[] = [
      ...messages.slice(-6),
      { role: 'user', content: question },
    ]
    setPrompt('')
    setError('')
    setBusy(true)
    try {
      const reply = await chatWithAssistant(conversation)
      setMessages([...conversation, { role: 'assistant', content: reply }])
    } catch (requestError) {
      setPrompt(question)
      setError(requestError instanceof Error ? requestError.message : 'The assistant could not reply.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ai-chat-widget">
      {open && (
        <section className="ai-chat-panel" aria-label="AI research helper" id="ai-chat-panel">
          <header className="ai-chat-header">
            <div>
              <span className="eyebrow">CLAIM CHECK ASSISTANT</span>
              <h2>Research helper</h2>
              <p>Ask about claims, evidence, and source quality.</p>
            </div>
            <button
              aria-label="Start a new chat"
              className="ai-chat-reset"
              disabled={busy || messages.length === 0}
              onClick={() => {
                setMessages([])
                setError('')
              }}
              type="button"
            >
              New chat
            </button>
          </header>
          <div className="ai-chat-messages" aria-live="polite" ref={messageList} role="log">
            {messages.length === 0 && (
              <p className="ai-chat-welcome">
                I can help you think through how to evaluate a claim. I can’t browse the web or verify current events.
              </p>
            )}
            {messages.map((message, index) => (
              <article className={`ai-chat-message ai-chat-message-${message.role}`} key={`${index}-${message.role}`}>
                <span>{message.role === 'user' ? 'You' : 'Helper'}</span>
                <p>{message.content}</p>
              </article>
            ))}
            {busy && <p className="ai-chat-thinking">Thinking…</p>}
          </div>
          {error && <p className="ai-chat-error" role="alert">{error}</p>}
          <form className="ai-chat-form" onSubmit={(event) => void handleSubmit(event)}>
            <label className="visually-hidden" htmlFor="ai-chat-prompt">Your question</label>
            <textarea
              id="ai-chat-prompt"
              maxLength={1200}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Ask a question…"
              required
              rows={2}
              value={prompt}
            />
            <button className="button button-primary" disabled={busy || !prompt.trim()} type="submit">
              {busy ? '…' : 'Send'}
            </button>
          </form>
          <p className="ai-chat-privacy">Messages are sent to NVIDIA. Don’t share private information; AI responses may be wrong.</p>
        </section>
      )}
      <button
        aria-controls={open ? 'ai-chat-panel' : undefined}
        aria-expanded={open}
        className="ai-chat-toggle"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <span aria-hidden="true">{open ? '×' : '✳'}</span>
        {open ? 'Close helper' : 'Ask AI'}
      </button>
    </div>
  )
}
