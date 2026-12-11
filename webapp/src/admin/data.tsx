import { collection, collectionGroup, getDocs, query, where, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Spinner } from '../components/ui'
import { INTERVENTION_BY_ID } from '../content/interventions'
import type { ActivityDay } from '../lib/activity'
import { addDays, toISODate, today } from '../lib/dates'
import type { Assessment, Child, Entry, Incident, Intervention, InterventionLog, Participant, Relation, Study, Task, UserProfile } from '../lib/types'
import { adminDb } from './firebaseAdmin'

/**
 * Loads the whole dataset once (and on Refresh). Fine for a research deployment of a few hundred
 * families; beyond a few thousand it should move to counters kept by Cloud Functions.
 */
export const ACTIVITY_DAYS = 180

export type WithChild<T> = T & { childId: string }
export type LogRow = WithChild<InterventionLog> & { interventionId: string }
export type ParticipantRow = Participant & { studyId: string }
export type AuditRow = { id: string; uid: string; email: string; action: string; target: string; at: number }

export interface AdminData {
  users: UserProfile[]
  children: Child[]
  studies: Study[]
  participants: ParticipantRow[]
  activity: ActivityDay[]
  entries: WithChild<Entry>[]
  incidents: WithChild<Incident>[]
  assessments: WithChild<Assessment>[]
  interventions: WithChild<Intervention>[]
  logs: LogRow[]
  tasks: WithChild<Task>[]
  loadedAt: number
}

/** Any record a person wrote about a child, flattened for activity counts and feeds. */
export interface RecordRow {
  kind: 'sleep' | 'mood' | 'appetite' | 'incident' | 'assessment' | 'session'
  childId: string
  authorUid: string
  authorName: string
  authorRelation: Relation
  at: number
  day: string
  label: string
}

export type UserStatus = 'active' | 'lapsing' | 'inactive' | 'never'

export interface UserStat {
  user: UserProfile
  lastActive: number | null
  activeDays7: number
  activeDays30: number
  sessions30: number
  minutes30: number
  records30: number
  recordsTotal: number
  childLinks: { child: Child; relation: Relation; owner: boolean }[]
  studiesOwned: number
  status: UserStatus
  days: Set<string>
}

export interface ChildStat {
  child: Child
  records7: number
  records30: number
  recordsTotal: number
  trackedDays30: number
  lastRecord: number | null
  assessments: number
  activeInterventions: number
  incidents30: number
  study: Study | null
}

interface Derived {
  records: RecordRow[]
  userStats: UserStat[]
  userById: Map<string, UserStat>
  childStats: ChildStat[]
  childById: Map<string, ChildStat>
  studyById: Map<string, Study>
  /** uid → set of days with any use (app opened or something recorded). */
  activeDaysByUser: Map<string, Set<string>>
}

const rows = <T,>(docs: QueryDocumentSnapshot<DocumentData>[]): T[] => docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T)
const childRows = <T,>(docs: QueryDocumentSnapshot<DocumentData>[]): WithChild<T>[] =>
  docs.map((d) => ({ ...(d.data() as object), id: d.id, childId: d.ref.parent.parent!.id }) as unknown as WithChild<T>)

async function loadAll(): Promise<AdminData> {
  const from = addDays(today(), -ACTIVITY_DAYS)
  const g = (name: string) => getDocs(collectionGroup(adminDb, name)).then((s) => s.docs)
  const [users, children, studies, activity, participants, entries, incidents, assessments, interventions, logs, tasks] = await Promise.all([
    getDocs(collection(adminDb, 'users')).then((s) => rows<UserProfile>(s.docs).map((u) => ({ ...u, uid: u.uid ?? (u as unknown as { id: string }).id }))),
    getDocs(collection(adminDb, 'children')).then((s) => rows<Child>(s.docs)),
    getDocs(collection(adminDb, 'studies')).then((s) => rows<Study>(s.docs)),
    getDocs(query(collection(adminDb, 'activity'), where('date', '>=', from))).then((s) => rows<ActivityDay>(s.docs)),
    g('participants').then((docs) => docs.map((d) => ({ ...(d.data() as Participant), studyId: d.ref.parent.parent!.id }))),
    g('entries').then((d) => childRows<Entry>(d)),
    g('incidents').then((d) => childRows<Incident>(d)),
    g('assessments').then((d) => childRows<Assessment>(d)),
    g('interventions').then((d) => childRows<Intervention>(d)),
    g('logs').then((docs) =>
      docs.map((d) => {
        const iv = d.ref.parent.parent!
        return { ...(d.data() as InterventionLog), id: d.id, interventionId: iv.id, childId: iv.parent.parent!.id }
      }),
    ),
    g('tasks').then((d) => childRows<Task>(d)),
  ])
  return { users, children, studies, activity, participants, entries, incidents, assessments, interventions, logs, tasks, loadedAt: Date.now() }
}

const dayOf = (ms: number) => toISODate(new Date(ms))

function derive(d: AdminData): Derived {
  const ivTitle = new Map(d.interventions.map((i) => [i.id, i.custom?.title ?? (i.templateId ? INTERVENTION_BY_ID[i.templateId]?.title.en : null) ?? 'Intervention']))
  const records: RecordRow[] = [
    ...d.entries.map((e) => ({ kind: e.type, childId: e.childId, authorUid: e.authorUid, authorName: e.authorName, authorRelation: e.authorRelation, at: e.updatedAt, day: dayOf(e.updatedAt), label: `${e.type} diary for ${e.date}` })),
    ...d.incidents.map((i) => ({ kind: 'incident' as const, childId: i.childId, authorUid: i.authorUid, authorName: i.authorName, authorRelation: i.authorRelation, at: i.createdAt, day: dayOf(i.createdAt), label: `Incident (${i.severity})` })),
    ...d.assessments.map((a) => ({ kind: 'assessment' as const, childId: a.childId, authorUid: a.authorUid, authorName: a.authorName, authorRelation: a.authorRelation, at: a.createdAt, day: dayOf(a.createdAt), label: `${a.instrument} questionnaire (${a.phase})` })),
    ...d.logs.map((l) => ({ kind: 'session' as const, childId: l.childId, authorUid: l.authorUid, authorName: l.authorName, authorRelation: l.authorRelation, at: l.createdAt, day: dayOf(l.createdAt), label: `Session: ${ivTitle.get(l.interventionId) ?? ''}` })),
  ]
    .filter((r) => typeof r.at === 'number')
    .sort((a, b) => b.at - a.at)

  const t = today()
  const d7 = addDays(t, -6)
  const d30 = addDays(t, -29)

  const activeDaysByUser = new Map<string, Set<string>>()
  const mark = (uid: string, day: string) => {
    let s = activeDaysByUser.get(uid)
    if (!s) activeDaysByUser.set(uid, (s = new Set()))
    s.add(day)
  }
  for (const a of d.activity) mark(a.uid, a.date)
  for (const r of records) mark(r.authorUid, r.day)

  const lastActivityAt = new Map<string, number>()
  const bump = (uid: string, at: number) => lastActivityAt.set(uid, Math.max(lastActivityAt.get(uid) ?? 0, at))
  for (const a of d.activity) bump(a.uid, a.lastAt)
  for (const r of records) bump(r.authorUid, r.at)

  const recordsByUser = new Map<string, RecordRow[]>()
  for (const r of records) {
    const l = recordsByUser.get(r.authorUid) ?? []
    l.push(r)
    recordsByUser.set(r.authorUid, l)
  }

  const userStats: UserStat[] = d.users.map((user) => {
    const days = activeDaysByUser.get(user.uid) ?? new Set<string>()
    const act30 = d.activity.filter((a) => a.uid === user.uid && a.date >= d30)
    const recs = recordsByUser.get(user.uid) ?? []
    const last = lastActivityAt.get(user.uid) ?? null
    const ago = last ? (Date.now() - last) / 86400000 : Infinity
    const childLinks = d.children
      .filter((c) => c.memberUids?.includes(user.uid))
      .map((c) => ({ child: c, relation: c.members[user.uid]?.relation, owner: c.ownerUid === user.uid }))
    return {
      user,
      lastActive: last,
      activeDays7: [...days].filter((x) => x >= d7).length,
      activeDays30: [...days].filter((x) => x >= d30).length,
      sessions30: act30.reduce((s, a) => s + (a.sessions ?? 0), 0),
      minutes30: act30.reduce((s, a) => s + (a.minutes ?? 0), 0),
      records30: recs.filter((r) => r.day >= d30).length,
      recordsTotal: recs.length,
      childLinks,
      studiesOwned: d.studies.filter((s) => s.ownerUid === user.uid).length,
      status: last === null ? 'never' : ago <= 7 ? 'active' : ago <= 30 ? 'lapsing' : 'inactive',
      days,
    }
  })

  const studyById = new Map(d.studies.map((s) => [s.id, s]))
  const childStats: ChildStat[] = d.children.map((child) => {
    const recs = records.filter((r) => r.childId === child.id)
    return {
      child,
      records7: recs.filter((r) => r.day >= d7).length,
      records30: recs.filter((r) => r.day >= d30).length,
      recordsTotal: recs.length,
      trackedDays30: new Set(d.entries.filter((e) => e.childId === child.id && e.date >= d30).map((e) => e.date)).size,
      lastRecord: recs[0]?.at ?? null,
      assessments: d.assessments.filter((a) => a.childId === child.id).length,
      activeInterventions: d.interventions.filter((i) => i.childId === child.id && i.status === 'active').length,
      incidents30: d.incidents.filter((i) => i.childId === child.id && i.date >= d30).length,
      study: child.studyId ? studyById.get(child.studyId) ?? null : null,
    }
  })

  return {
    records,
    userStats,
    userById: new Map(userStats.map((u) => [u.user.uid, u])),
    childStats,
    childById: new Map(childStats.map((c) => [c.child.id, c])),
    studyById,
    activeDaysByUser,
  }
}

interface Ctx {
  data: AdminData
  derived: Derived
  refreshing: boolean
  refresh: () => void
}

const DataCtx = createContext<Ctx | null>(null)

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const refresh = useCallback(() => {
    setRefreshing(true)
    setError('')
    loadAll()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setRefreshing(false))
  }, [])

  useEffect(refresh, [refresh])
  const derived = useMemo(() => (data ? derive(data) : null), [data])

  if (error && !data)
    return (
      <div className="m-6 rounded-2xl bg-rose-50 p-5 text-rose-700">
        <div className="font-bold">Could not load data</div>
        <p className="mt-1 text-sm">{error}</p>
        <p className="mt-2 text-sm">If this says “Missing or insufficient permissions”, publish the latest firestore.rules and check that this account has a document in the admins collection.</p>
      </div>
    )
  if (!data || !derived) return <Spinner label="Loading all app data…" />
  return <DataCtx.Provider value={{ data, derived, refreshing, refresh }}>{children}</DataCtx.Provider>
}

export function useAdminData() {
  const v = useContext(DataCtx)
  if (!v) throw new Error('useAdminData outside provider')
  return v
}
