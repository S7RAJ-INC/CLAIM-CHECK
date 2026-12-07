import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  createGroup,
  adminDeleteTopicGroup,
  deleteTopicGroup,
  getGroupMessages,
  getGroups,
  getJoinedGroups,
  getVisitorId,
  joinGroup,
  leaveGroup,
  postGroupMessage,
  type GroupMessage,
  type TopicGroup,
} from './api'

interface GroupsPanelProps {
  isAdmin: boolean
  onActiveGroup: (group: TopicGroup | null) => void
  onPostClaim: () => void
}

export default function GroupsPanel({ isAdmin, onActiveGroup, onPostClaim }: GroupsPanelProps) {
  const [groups, setGroups] = useState<TopicGroup[]>([])
  const [joinedIds, setJoinedIds] = useState<string[]>([])
  const [activeGroup, setActiveGroup] = useState<TopicGroup | null>(null)
  const [messages, setMessages] = useState<GroupMessage[]>([])
  const [displayName, setDisplayName] = useState(
    () => sessionStorage.getItem('claim-check-display-name') || 'Curious reader',
  )
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const visitorId = getVisitorId()

  async function refreshGroups() {
    const updatedGroups = await getGroups(true)
    setGroups(updatedGroups)
  }

  useEffect(() => {
    let active = true
    Promise.all([getGroups(), getJoinedGroups(visitorId)])
      .then(([groupResult, membershipResult]) => {
        if (!active) return
        setGroups(groupResult)
        setJoinedIds(membershipResult)
      })
      .catch((error: unknown) => {
        if (active) setNotice(error instanceof Error ? error.message : 'Could not load topic groups.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [visitorId])

  useEffect(() => {
    if (!activeGroup) {
      return
    }
    let active = true
    const loadMessages = async () => {
      try {
        const result = await getGroupMessages(activeGroup.id)
        if (active) setMessages(result)
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : 'Could not load group messages.')
      }
    }
    void loadMessages()
    const timer = window.setInterval(() => void loadMessages(), 5000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [activeGroup])

  useEffect(() => {
    if (!activeGroup || messages.length === 0) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    bottomRef.current?.scrollIntoView({ behavior, block: 'nearest' })
  }, [activeGroup, messages])

  function rememberName(value: string) {
    setDisplayName(value)
    sessionStorage.setItem('claim-check-display-name', value)
  }

  function openGroup(group: TopicGroup) {
    setMessages([])
    setActiveGroup(group)
    onActiveGroup(group)
    setNotice('')
  }

  async function handleJoin(group: TopicGroup) {
    setBusy(true)
    setNotice('')
    try {
      await joinGroup(group.id, { visitorId, displayName })
      const next = [...new Set([...joinedIds, group.id])]
      setJoinedIds(next)
      openGroup(group)
      await refreshGroups()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not join this group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleLeave() {
    if (!activeGroup) return
    setBusy(true)
    try {
      await leaveGroup(activeGroup.id, visitorId)
      const next = joinedIds.filter((id) => id !== activeGroup.id)
      setJoinedIds(next)
      setMessages([])
      setActiveGroup(null)
      onActiveGroup(null)
      setNotice('You left the topic group.')
      await refreshGroups()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not leave this group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    const form = event.currentTarget
    const data = new FormData(form)
    try {
      const result = await createGroup({
        name: String(data.get('name') ?? ''),
        description: String(data.get('description') ?? ''),
        displayName,
        visitorId,
      })
      await refreshGroups()
      const created = {
        id: result.id,
        name: String(data.get('name') ?? '').trim(),
        description: String(data.get('description') ?? '').trim(),
        createdAt: new Date().toISOString(),
        memberCount: 1,
        messageCount: 0,
        claimCount: 0,
      }
      setJoinedIds((current) => [...new Set([...current, result.id])])
      setShowCreateForm(false)
      form.reset()
      openGroup(created)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create this topic group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteGroup(group: TopicGroup) {
    if (!window.confirm(`Delete “${group.name}”? Its messages and memberships will be removed. Claims will remain public, outside the group.`)) return
    setBusy(true)
    setNotice('')
    try {
      const result = isAdmin
        ? await adminDeleteTopicGroup(group.id)
        : await deleteTopicGroup(group.id, visitorId)
      if (activeGroup?.id === group.id) {
        setMessages([])
        setActiveGroup(null)
        onActiveGroup(null)
      }
      await refreshGroups()
      const count = result.preservedClaims
      setNotice(`Topic group deleted. ${count} claim${count === 1 ? '' : 's'} remain in the public feed.`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not delete this topic group.')
    } finally {
      setBusy(false)
    }
  }

  async function handleMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeGroup) return
    const form = event.currentTarget
    const data = new FormData(form)
    const body = String(data.get('message') ?? '').trim()
    if (!body) return
    setBusy(true)
    setNotice('')
    try {
      const result = await postGroupMessage(activeGroup.id, { message: body, visitorId })
      setMessages((current) => [...current, result.message])
      form.reset()
      await refreshGroups()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not post your message.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="groups-section" id="topic-groups">
      <div className="groups-heading">
        <div>
          <span className="eyebrow">LEARN TOGETHER</span>
          <h2>Topic groups<span className="brand-dot">.</span></h2>
          <p>Join focused conversations, ask questions, and share claims for verification.</p>
        </div>
        <label className="display-name-field">
          Your group name
          <input
            maxLength={40}
            onChange={(event) => rememberName(event.target.value)}
            value={displayName}
          />
        </label>
      </div>

      {notice && <p className="group-notice" role="status">{notice}</p>}

      {activeGroup ? (
        <section className="group-chat-panel" aria-label={`${activeGroup.name} group chat`}>
          <div className="group-chat-header">
            <div>
              <button className="text-button" onClick={() => {
                setMessages([])
                setActiveGroup(null)
                onActiveGroup(null)
              }} type="button">← All topic groups</button>
              <span className="eyebrow">TOPIC ROOM</span>
              <h3>{activeGroup.name}</h3>
              {activeGroup.description && <p>{activeGroup.description}</p>}
            </div>
            <div className="group-chat-actions">
              <button className="button button-outline" onClick={onPostClaim} type="button">Post a claim</button>
              <button
                className="delete-resource-button"
                disabled={busy}
                onClick={() => void handleDeleteGroup(activeGroup)}
                title={isAdmin ? 'Delete this group as an administrator.' : "Only the original creator's browser session can delete this group."}
                type="button"
              >
                Delete group
              </button>
              <button className="text-button leave-button" disabled={busy} onClick={() => void handleLeave()} type="button">Leave group</button>
            </div>
          </div>
          <div className="chat-guidance">Keep it kind, curious, and focused on sources. Group posts are public.</div>
          <div className="chat-messages" aria-live="polite">
            {messages.length === 0 && <p className="empty-chat">Start the conversation. What would you like to understand about {activeGroup.name}?</p>}
            {messages.map((message) => (
              <article className="chat-message" key={message.id}>
                <div><strong>{message.display_name}</strong><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time></div>
                <p>{message.body}</p>
              </article>
            ))}
            <div ref={bottomRef} />
          </div>
          <form className="chat-compose" onSubmit={(event) => void handleMessage(event)}>
            <label className="sr-only" htmlFor="group-message">Write a message</label>
            <textarea id="group-message" maxLength={1200} name="message" placeholder={`Message ${activeGroup.name}…`} required rows={2} />
            <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Sending…' : 'Send'} <span aria-hidden="true">↗</span></button>
          </form>
        </section>
      ) : (
        <>
          <div className="group-list-header">
            <span>{groups.length} open topic {groups.length === 1 ? 'group' : 'groups'}</span>
            <button className="button button-primary" onClick={() => setShowCreateForm((value) => !value)} type="button">
              {showCreateForm ? 'Cancel' : '+ Create a topic group'}
            </button>
          </div>
          {showCreateForm && (
            <form className="create-group-form" onSubmit={(event) => void handleCreate(event)}>
              <h3>Create a focused topic room</h3>
              <p>Choose a specific subject people can explore and verify claims about.</p>
              <label>Topic group name<input autoFocus maxLength={60} minLength={3} name="name" placeholder="e.g. Climate & Environment" required /></label>
              <label>What belongs in this group?<textarea maxLength={500} name="description" placeholder="A short guide to the topic and conversation" rows={2} /></label>
              <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create group'}</button>
            </form>
          )}
          {loading && <div className="group-empty">Loading topic groups…</div>}
          {!loading && groups.length === 0 && <div className="group-empty">No topic rooms yet. Start one around a subject you want to understand.</div>}
          <div className="group-grid">
            {groups.map((group) => {
              const isMember = joinedIds.includes(group.id)
              return (
                <article className="group-card" key={group.id}>
                  <div className="group-card-icon" aria-hidden="true">#</div>
                  <span className="eyebrow">{isMember ? 'YOU’RE A MEMBER' : 'OPEN COMMUNITY'}</span>
                  <h3>{group.name}</h3>
                  <p>{group.description || 'A community space to discuss this subject and check claims together.'}</p>
                  <div className="group-stats">
                    <span>{group.memberCount} members</span>
                    <span>{group.claimCount} claims</span>
                    <span>{group.messageCount} messages</span>
                  </div>
                  <div className="group-card-actions">
                    <button
                      className={isMember ? 'button button-outline' : 'button button-primary'}
                      disabled={busy}
                      onClick={() => isMember ? openGroup(group) : void handleJoin(group)}
                      type="button"
                    >
                      {isMember ? 'Open discussion' : 'Join group'} <span aria-hidden="true">↗</span>
                    </button>
                    <button
                      className="delete-resource-button"
                      disabled={busy}
                      onClick={() => void handleDeleteGroup(group)}
                      title={isAdmin ? 'Delete this group as an administrator.' : "Only the original creator's browser session can delete this group."}
                      type="button"
                    >
                      Delete group
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
