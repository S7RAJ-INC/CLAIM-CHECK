import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getAdminSession, loginAdmin, logoutAdmin } from './api'

type GateStage = 'keyword' | 'transition-to-admin'

interface AdminAccessProps {
  isAdmin: boolean
  onAdminChange: (value: boolean) => void
}

export default function AdminAccess({ isAdmin, onAdminChange }: AdminAccessProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [stage, setStage] = useState<GateStage>('keyword')
  const [keyword, setKeyword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef<number | null>(null)

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
  }, [])

  function closeGate() {
    if (busy || stage.startsWith('transition')) return
    setIsOpen(false)
    setKeyword('')
    setError('')
  }

  function openGate() {
    setStage('keyword')
    setKeyword('')
    setError('')
    setIsOpen(true)
  }

  async function handleKeywordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (keyword.trim().toUpperCase() !== 'MIPL') {
      setError('That session phrase is not correct.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await loginAdmin('MIPL')
      await getAdminSession()
      setStage('transition-to-admin')
      timer.current = window.setTimeout(() => window.location.reload(), 1200)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not verify admin access.')
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    setError('')
    try {
      await logoutAdmin()
      onAdminChange(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not end the admin session.')
      setIsOpen(true)
      setStage('keyword')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className={`admin-access-button${isAdmin ? ' admin-access-active' : ''}`}
        disabled={busy}
        onClick={() => void (isAdmin ? handleLogout() : openGate())}
        type="button"
      >
        {busy && isAdmin ? 'Ending session…' : isAdmin ? 'Admin mode · Exit' : 'Admin access'}
      </button>
      {isOpen && (
        <div className="admin-gate">
          <section aria-labelledby="admin-gate-title" aria-modal="true" className="admin-gate-card" role="dialog">
            <button
              aria-label="Close admin access"
              className="admin-gate-close"
              disabled={busy || stage.startsWith('transition')}
              onClick={closeGate}
              type="button"
            >
              ×
            </button>
            <span className="eyebrow">CLAIM CHECK · PRIVATE SESSION</span>
            <h2 id="admin-gate-title">Admin access</h2>
            {stage === 'keyword' && (
              <form className="admin-gate-form" onSubmit={handleKeywordSubmit}>
                <p>Enter the admin phrase to unlock administrator controls. The site will reload after the transition.</p>
                <label htmlFor="admin-session-phrase">Session phrase</label>
                <input
                  autoComplete="off"
                  autoFocus
                  id="admin-session-phrase"
                  onChange={(event) => setKeyword(event.target.value)}
                  value={keyword}
                />
                {error && <p className="admin-gate-error" role="alert">{error}</p>}
                <button className="button button-primary" disabled={busy} type="submit">
                  {busy ? 'Verifying…' : 'Enter admin mode'} <span aria-hidden="true">↗</span>
                </button>
              </form>
            )}
            <p className="admin-gate-footnote">The session expires automatically after one hour.</p>
          </section>
          {stage.startsWith('transition') && (
            <div aria-live="polite" className={`admin-cloud-transition ${stage}`}>
              <div aria-hidden="true" className="admin-cloud" />
              <p>Admin mode unlocked · Reloading</p>
            </div>
          )}
        </div>
      )}
    </>
  )
}
