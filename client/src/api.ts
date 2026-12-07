export type VoteChoice = 'REAL' | 'FAKE' | 'UNSURE'

export interface Claim {
  id: string
  headline: string
  claim: string
  context: string
  createdAt: string
  sourceCount: number
  groupId: string | null
  groupName: string | null
  votes: {
    real: number
    fake: number
    unsure: number
    total: number
  }
}

export interface Source {
  id: string
  title: string
  url: string
  publisher: string
  excerpt: string
  created_at: string
}

export interface Evidence {
  assessment: 'supporting' | 'disputing' | 'mixed' | 'insufficient'
  summary: string
  sourceIds: string[]
  generatedAt: string
}

export interface ClaimDetail {
  claim: Claim
  sources: Source[]
  evidence: Evidence | null
}

export interface TopicGroup {
  id: string
  name: string
  description: string
  createdAt: string
  memberCount: number
  messageCount: number
  claimCount: number
}

export interface GroupMessage {
  id: string
  group_id: string
  display_name: string
  body: string
  created_at: string
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AdminSession {
  authenticated: boolean
  expiresAt: string
}

function ownershipKey(kind: 'claim', id: string): string {
  return `claim-check-created-${kind}:${id}`
}

export function rememberCreatedClaim(id: string): void {
  sessionStorage.setItem(ownershipKey('claim', id), '1')
}

export function ownsClaim(id: string): boolean {
  return sessionStorage.getItem(ownershipKey('claim', id)) === '1'
}

export function forgetCreatedClaim(id: string): void {
  sessionStorage.removeItem(ownershipKey('claim', id))
}

interface ApiErrorBody {
  error?: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body
        ? (body as ApiErrorBody).error
        : undefined
    throw new Error(message || `Request failed (${response.status}).`)
  }
  return body as T
}

export function getVisitorId(): string {
  const key = 'claim-check-visitor'
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const id = crypto.randomUUID()
  sessionStorage.setItem(key, id)
  return id
}

export async function getClaims(
  sort: 'recent' | 'trending',
  groupId?: string,
  fresh = false,
): Promise<Claim[]> {
  const query = new URLSearchParams({ sort })
  if (groupId) query.set('groupId', groupId)
  if (fresh) query.set('fresh', '1')
  const result = await request<{ claims: Claim[] }>(`/api/claims?${query}`)
  return result.claims
}

export function getClaim(id: string): Promise<ClaimDetail> {
  return request<ClaimDetail>(`/api/claims/${encodeURIComponent(id)}`)
}

export function submitClaim(values: {
  headline: string
  claim: string
  context: string
  visitorId: string
  groupId?: string
  source: { title: string; url: string; publisher: string; excerpt: string }
}): Promise<{ id: string }> {
  return request('/api/claims', { method: 'POST', body: JSON.stringify(values) })
}

export function deleteClaim(claimId: string, visitorId: string): Promise<{ deleted: boolean }> {
  return request(`/api/claims/${encodeURIComponent(claimId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ visitorId }),
  })
}

export function adminDeleteClaim(claimId: string): Promise<{ deleted: boolean }> {
  return request(`/api/admin/claims/${encodeURIComponent(claimId)}`, { method: 'DELETE' })
}

export function addSource(
  claimId: string,
  values: { title: string; url: string; publisher: string; excerpt: string },
): Promise<{ id: string }> {
  return request(`/api/claims/${encodeURIComponent(claimId)}/sources`, {
    method: 'POST',
    body: JSON.stringify(values),
  })
}

export function castVote(
  claimId: string,
  choice: VoteChoice,
): Promise<{ votes: Claim['votes'] }> {
  return request(`/api/claims/${encodeURIComponent(claimId)}/votes`, {
    method: 'POST',
    body: JSON.stringify({ choice, visitorId: getVisitorId() }),
  })
}

export function summarizeEvidence(claimId: string): Promise<{ evidence: Evidence }> {
  return request(`/api/claims/${encodeURIComponent(claimId)}/summary`, {
    method: 'POST',
    body: '{}',
  })
}

export async function chatWithAssistant(messages: ChatTurn[]): Promise<string> {
  const result = await request<{ reply: string }>('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ messages }),
  })
  return result.reply
}

export async function getGroups(fresh = false): Promise<TopicGroup[]> {
  const suffix = fresh ? '?fresh=1' : ''
  const result = await request<{ groups: TopicGroup[] }>(`/api/groups${suffix}`)
  return result.groups
}

export async function getJoinedGroups(visitorId: string): Promise<string[]> {
  const query = new URLSearchParams({ visitorId })
  const result = await request<{ groupIds: string[] }>(`/api/groups/memberships?${query}`)
  return result.groupIds
}

export function createGroup(values: {
  name: string
  description: string
  displayName: string
  visitorId: string
}): Promise<{ id: string }> {
  return request('/api/groups', { method: 'POST', body: JSON.stringify(values) })
}

export function deleteTopicGroup(
  groupId: string,
  visitorId: string,
): Promise<{ deleted: boolean; preservedClaims: number }> {
  return request(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ visitorId }),
  })
}

export function adminDeleteTopicGroup(
  groupId: string,
): Promise<{ deleted: boolean; preservedClaims: number }> {
  return request(`/api/admin/groups/${encodeURIComponent(groupId)}`, { method: 'DELETE' })
}

export function loginAdmin(accessKey: string): Promise<AdminSession> {
  return request('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ accessKey }),
  })
}

export function getAdminSession(): Promise<AdminSession> {
  return request('/api/admin/session')
}

export function logoutAdmin(): Promise<{ authenticated: boolean }> {
  return request('/api/admin/logout', { method: 'POST', body: '{}' })
}

export function joinGroup(
  groupId: string,
  values: { displayName: string; visitorId: string },
): Promise<{ joined: boolean }> {
  return request(`/api/groups/${encodeURIComponent(groupId)}/join`, {
    method: 'POST',
    body: JSON.stringify(values),
  })
}

export function leaveGroup(groupId: string, visitorId: string): Promise<{ left: boolean }> {
  return request(`/api/groups/${encodeURIComponent(groupId)}/leave`, {
    method: 'POST',
    body: JSON.stringify({ visitorId }),
  })
}

export async function getGroupMessages(groupId: string): Promise<GroupMessage[]> {
  const result = await request<{ messages: GroupMessage[] }>(
    `/api/groups/${encodeURIComponent(groupId)}/messages`,
  )
  return result.messages
}

export function postGroupMessage(
  groupId: string,
  values: { message: string; visitorId: string },
): Promise<{ message: GroupMessage }> {
  return request(`/api/groups/${encodeURIComponent(groupId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(values),
  })
}
