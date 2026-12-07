import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  addSource,
  adminDeleteClaim,
  castVote,
  deleteClaim,
  forgetCreatedClaim,
  getAdminSession,
  getVisitorId,
  getClaim,
  getClaims,
  ownsClaim,
  rememberCreatedClaim,
  submitClaim,
  summarizeEvidence,
  type Claim,
  type ClaimDetail,
  type Evidence,
  type VoteChoice,
  type TopicGroup,
} from './api'
import GroupsPanel from './GroupsPanel'
import Chatbot from './Chatbot'
import AdminAccess from './AdminAccess'
import './App.css'

const voteLabels: Record<VoteChoice, string> = {
  REAL: 'Real',
  FAKE: 'Fake',
  UNSURE: 'Unsure',
}

function scrollToId(id: string) {
  const element = document.getElementById(id)
  if (!element) return
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  element.scrollIntoView({ behavior })
}

function percentage(value: number, total: number) {
  return total === 0 ? 0 : Math.round((value / total) * 100)
}

function ClaimCard({
  claim,
  isAdmin,
  isOwner,
  onChanged,
}: {
  claim: Claim
  isAdmin: boolean
  isOwner: boolean
  onChanged: () => void
}) {
  const [detail, setDetail] = useState<ClaimDetail | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [summary, setSummary] = useState<Evidence | null>(null)
  const [showSourceForm, setShowSourceForm] = useState(false)

  const loadDetail = useCallback(async () => {
    const result = await getClaim(claim.id)
    setDetail(result)
    setSummary(result.evidence)
  }, [claim.id])

  async function handleVote(choice: VoteChoice) {
    setBusy(true)
    setNotice('')
    try {
      const result = await castVote(claim.id, choice)
      setNotice(`Your ${voteLabels[choice].toLowerCase()} vote was counted.`)
      if (detail) setDetail({ ...detail, claim: { ...detail.claim, votes: result.votes } })
      onChanged()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save your vote.')
    } finally {
      setBusy(false)
    }
  }

  async function handleExpand() {
    if (!expanded && !detail) {
      setBusy(true)
      try {
        await loadDetail()
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Could not load claim details.')
        setBusy(false)
        return
      }
      setBusy(false)
    }
    setExpanded((value) => !value)
  }

  async function handleSummary() {
    setBusy(true)
    setNotice('Comparing submitted evidence…')
    try {
      const result = await summarizeEvidence(claim.id)
      setSummary(result.evidence)
      setNotice('AI-assisted only. Follow the source links and decide for yourself.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create the summary.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSourceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    setBusy(true)
    setNotice('')
    const form = event.currentTarget
    const data = new FormData(form)
    try {
      await addSource(claim.id, {
        title: String(data.get('title') ?? ''),
        url: String(data.get('url') ?? ''),
        publisher: String(data.get('publisher') ?? ''),
        excerpt: String(data.get('excerpt') ?? ''),
      })
      form.reset()
      await loadDetail()
      setNotice('Source added.')
      onChanged()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not add the source.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete “${claim.headline}”? This also removes its sources, votes, and evidence summary.`)) return
    setBusy(true)
    setNotice('')
    try {
      if (isAdmin) await adminDeleteClaim(claim.id)
      else await deleteClaim(claim.id, getVisitorId())
      forgetCreatedClaim(claim.id)
      onChanged()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not delete the claim.')
    } finally {
      setBusy(false)
    }
  }

  const votes = detail?.claim.votes ?? claim.votes

  return (
    <article className="claim-card">
      <div className="claim-card-topline">
        <div className="claim-badges">
          <span className="source-count">{claim.sourceCount} {claim.sourceCount === 1 ? 'source' : 'sources'}</span>
          {claim.groupName && <span className="topic-badge">{claim.groupName}</span>}
        </div>
        <div className="claim-card-actions">
          <time dateTime={claim.createdAt}>{new Date(claim.createdAt).toLocaleDateString()}</time>
          {(isOwner || isAdmin) && (
            <button
              className="delete-resource-button"
              disabled={busy}
              onClick={() => void handleDelete()}
              title={isAdmin ? 'Delete this claim as an administrator.' : 'Delete the claim you created.'}
              type="button"
            >
              Delete claim
            </button>
          )}
        </div>
      </div>
      <h3>{claim.headline}</h3>
      <p className="claim-quote">{claim.claim}</p>
      <div className="vote-results" aria-label={`${votes.total} community votes`}>
        {(['REAL', 'FAKE', 'UNSURE'] as const).map((choice) => {
          const value = votes[choice.toLowerCase() as 'real' | 'fake' | 'unsure']
          return (
            <div className={`vote-result vote-result-${choice.toLowerCase()}`} key={choice}>
              <span>{voteLabels[choice]}</span>
              <span>{percentage(value, votes.total)}%</span>
              <div className="vote-track"><span style={{ width: `${percentage(value, votes.total)}%` }} /></div>
            </div>
          )
        })}
      </div>
      <div className="vote-actions">
        {(['REAL', 'FAKE', 'UNSURE'] as const).map((choice) => (
          <button
            className={`button button-vote button-${choice.toLowerCase()}`}
            disabled={busy}
            key={choice}
            onClick={() => void handleVote(choice)}
            type="button"
          >
            {voteLabels[choice]}
          </button>
        ))}
        <button className="text-button" onClick={() => void handleExpand()} type="button">
          {expanded ? 'Hide sources' : 'View evidence'} <span aria-hidden="true">↗</span>
        </button>
      </div>
      <p className="inline-notice" aria-live="polite">{notice}</p>

      {expanded && detail && (
        <div className="claim-details">
          {detail.claim.context && <p className="context-copy">{detail.claim.context}</p>}
          <div className="evidence-heading">
            <div>
              <span className="eyebrow">Community evidence</span>
              <h4>Sources to inspect</h4>
            </div>
            <button className="text-button" onClick={() => setShowSourceForm((value) => !value)} type="button">
              {showSourceForm ? 'Cancel' : '+ Add a source'}
            </button>
          </div>
          <ul className="source-list">
            {detail.sources.map((source) => (
              <li key={source.id}>
                <a href={source.url} rel="noreferrer noopener" target="_blank">{source.title} ↗</a>
                {source.publisher && <span className="source-publisher"> · {source.publisher}</span>}
                {source.excerpt && <p>{source.excerpt}</p>}
              </li>
            ))}
          </ul>
          {showSourceForm && (
            <form className="source-form" onSubmit={(event) => void handleSourceSubmit(event)}>
              <label>Source title<input name="title" maxLength={180} required /></label>
              <label>Publisher<input name="publisher" maxLength={180} /></label>
              <label className="form-wide">Source URL<input name="url" maxLength={1000} placeholder="https://" required type="url" /></label>
              <label className="form-wide">Relevant excerpt<textarea name="excerpt" maxLength={3000} rows={3} /></label>
              <button className="button button-primary" disabled={busy} type="submit">Add source</button>
            </form>
          )}
          <div className="ai-summary">
            <div className="ai-heading">
              <div><span className="eyebrow">AI-assisted, not a verdict</span><h4>Evidence summary</h4></div>
              <button className="button button-light" disabled={busy} onClick={() => void handleSummary()} type="button">
                {busy ? 'Working…' : 'Summarize'}
              </button>
            </div>
            {summary ? (
              <div className="summary-copy">
                <span className="assessment-pill">{summary.assessment}</span>
                <p>{summary.summary}</p>
              </div>
            ) : (
              <p className="muted-copy">Compares only submitted source details. Check the original sources yourself.</p>
            )}
            <p className="ai-privacy">The claim and submitted source details are sent to NVIDIA to generate this summary. Don’t include private information.</p>
          </div>
        </div>
      )}
      <p className="vote-disclaimer">Community votes are opinions, not verified facts.</p>
    </article>
  )
}

function App() {
  const [claims, setClaims] = useState<Claim[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [sort, setSort] = useState<'recent' | 'trending'>('trending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [activeGroup, setActiveGroup] = useState<TopicGroup | null>(null)
  const activeGroupId = activeGroup?.id

  const refreshClaims = useCallback(async () => {
    try {
      const result = await getClaims(sort, activeGroupId, true)
      setClaims(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load claims.')
    } finally {
      setLoading(false)
    }
  }, [sort, activeGroupId])

  useEffect(() => {
    let active = true
    getClaims(sort, activeGroupId, Boolean(activeGroupId))
      .then((result) => {
        if (active) {
          setClaims(result)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Could not load claims.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [sort, activeGroupId])

  useEffect(() => {
    let active = true
    getAdminSession()
      .then(() => {
        if (active) setIsAdmin(true)
      })
      .catch(() => {
        if (active) setIsAdmin(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setNotice('')
    const form = event.currentTarget
    const data = new FormData(form)
    try {
      const { id } = await submitClaim({
        headline: String(data.get('headline') ?? ''),
        claim: String(data.get('claim') ?? ''),
        context: String(data.get('context') ?? ''),
        visitorId: getVisitorId(),
        ...(activeGroup
          ? { groupId: activeGroup.id }
          : {}),
        source: {
          title: String(data.get('sourceTitle') ?? ''),
          url: String(data.get('sourceUrl') ?? ''),
          publisher: String(data.get('publisher') ?? ''),
          excerpt: String(data.get('excerpt') ?? ''),
        },
      })
      rememberCreatedClaim(id)
      form.reset()
      setShowForm(false)
      setNotice('Your claim is live. Add evidence and invite the community to weigh in.')
      await refreshClaims()
      scrollToId('community-feed')
    } catch (requestError) {
      setNotice(requestError instanceof Error ? requestError.message : 'Could not submit the claim.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a aria-label="Claim Check home" className="brand" href="#top">
          <span className="brand-mark">C</span>
          <span>CLAIM CHECK</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#community-feed">Explore</a>
          <a href="#topic-groups">Topic groups</a>
        </nav>
        <div className="header-actions">
          <AdminAccess isAdmin={isAdmin} onAdminChange={setIsAdmin} />
          <button className="button button-primary header-cta" onClick={() => {
            setShowForm(true)
            requestAnimationFrame(() => scrollToId('submit-claim'))
          }} type="button">Post a claim <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      <main id="top">
        <section className="hero-section">
          <div className="hero-copy">
            <div className="live-label"><span /> COMMUNITY FACT CHECKING</div>
            <h1>Pause the scroll.<br /><span>Check the claim.</span></h1>
            <p className="hero-intro">A headline is just the beginning. Bring the claim, share the sources, and let the evidence speak.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#community-feed">Explore claims <span aria-hidden="true">↓</span></a>
              <button className="button button-outline" onClick={() => {
                setShowForm(true)
                requestAnimationFrame(() => scrollToId('submit-claim'))
              }} type="button">Start a fact check</button>
            </div>
            <div className="hero-footnote"><span className="tiny-check">✓</span> Open sources. Shared perspective. No single verdict.</div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="orbital orbital-one" />
            <div className="orbital orbital-two" />
            <div className="signal-core"><span className="core-dot" /><span className="core-line" /></div>
            <div className="floating-card floating-card-top"><span className="floating-icon mint">↗</span><span><b>Source attached</b><small>Evidence added by community</small></span><i>●</i></div>
            <div className="floating-card floating-card-bottom"><span className="floating-icon coral">◎</span><span><b>Community weighing in</b><small>Every perspective counts</small></span></div>
            <span className="visual-caption">FOLLOW THE EVIDENCE</span>
          </div>
        </section>

        <section className="principle-strip" id="how-it-works">
          <div><span className="principle-number">01</span><p><strong>Start with a claim</strong><br />Not just a screenshot or a hot take.</p></div>
          <div><span className="principle-number">02</span><p><strong>Bring your sources</strong><br />Links make the conversation useful.</p></div>
          <div><span className="principle-number">03</span><p><strong>Weigh the evidence</strong><br />Votes show views, not proof.</p></div>
        </section>

        <GroupsPanel
          isAdmin={isAdmin}
          onActiveGroup={setActiveGroup}
          onPostClaim={() => {
            setShowForm(true)
            requestAnimationFrame(() => scrollToId('submit-claim'))
          }}
        />

        <section className="community-section" id="community-feed">
          <div className="section-heading">
            <div><span className="eyebrow">{activeGroup ? 'TOPIC GROUP VERIFICATION' : 'THE COMMUNITY DESK'}</span><h2>{activeGroup ? activeGroup.name : 'Claims in the open'}<span className="brand-dot">.</span></h2><p>{activeGroup ? 'Claims shared in this topic room.' : 'Read the claim. Check the sources. Make up your own mind.'}</p></div>
            <div className="feed-controls">
              <label className="sort-label" htmlFor="sort-claims">Sort by</label>
              <select id="sort-claims" onChange={(event) => setSort(event.target.value as 'recent' | 'trending')} value={sort}>
                <option value="trending">Most discussed</option>
                <option value="recent">Newest first</option>
              </select>
              <button className="button button-primary" onClick={() => {
                setShowForm(true)
                requestAnimationFrame(() => scrollToId('submit-claim'))
              }} type="button">+ Post claim</button>
            </div>
          </div>

          {showForm && (
            <section className="submit-panel" id="submit-claim">
              <div className="submit-heading"><div><span className="eyebrow">YOUR TURN</span><h3>Put a claim on the table</h3></div><button aria-label="Close form" className="close-button" onClick={() => setShowForm(false)} type="button">×</button></div>
              <form className="claim-form" onSubmit={(event) => void handleSubmit(event)}>
                {activeGroup && <p className="group-scope-note">This claim will be posted in <strong>{activeGroup.name}</strong>.</p>}
                <label>Headline<input maxLength={160} name="headline" placeholder="A clear, short headline" required /></label>
                <label className="form-wide">What exactly is being claimed?<textarea maxLength={2000} name="claim" placeholder="Write the claim as a statement that can be checked…" required rows={3} /></label>
                <label className="form-wide">Context (optional)<textarea maxLength={3000} name="context" placeholder="Where did you see it? What context might be missing?" rows={2} /></label>
                <div className="source-entry">
                  <span className="eyebrow">START WITH ONE SOURCE</span>
                  <label>Source title<input maxLength={180} name="sourceTitle" placeholder="Article or report title" required /></label>
                  <label>Publisher<input maxLength={180} name="publisher" placeholder="Publisher name" /></label>
                  <label className="form-wide">Source URL<input maxLength={1000} name="sourceUrl" placeholder="https://…" required type="url" /></label>
                  <label className="form-wide">Relevant excerpt (optional)<textarea maxLength={3000} name="excerpt" placeholder="A short passage that relates to the claim" rows={2} /></label>
                </div>
                <div className="form-footer"><p>Posts are public. Don’t include private information.</p><button className="button button-primary" disabled={submitting} type="submit">{submitting ? 'Posting…' : 'Publish claim'} <span aria-hidden="true">↗</span></button></div>
                {notice && <p className="form-notice" role="status">{notice}</p>}
              </form>
            </section>
          )}
          {!showForm && notice && <p className="form-notice page-notice" role="status">{notice}</p>}

          {error && <div className="state-message error-message" role="alert">{error}<button className="text-button" onClick={() => void refreshClaims()} type="button">Try again</button></div>}
          {loading && <div className="state-message">Gathering the latest claims…</div>}
          {!loading && !error && claims.length === 0 && <div className="state-message">No claims yet. Be the first to bring one to the community.</div>}
          <div className="claim-grid">
            {claims.map((claim) => (
              <ClaimCard
                claim={claim}
                isAdmin={isAdmin}
                isOwner={ownsClaim(claim.id)}
                key={claim.id}
                onChanged={() => void refreshClaims()}
              />
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand" href="#top"><span className="brand-mark">C</span><span>CLAIM CHECK</span></a>
        <p>Curiosity is a good place to start.</p>
        <span className="footer-note">AI summaries can be wrong. Always check the original sources.</span>
      </footer>
      <Chatbot />
    </div>
  )
}

export default App
