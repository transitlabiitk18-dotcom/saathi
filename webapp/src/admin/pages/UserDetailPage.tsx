import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge } from '../../components/ui'
import { addDays, formatDate, today } from '../../lib/dates'
import { RELATION_LABEL } from '../../lib/relations'
import { DayGrid, Section, StatCard, StatusBadge, fmtAgo, fmtDate, fmtDateTime, fmtMinutes, tick } from '../adminUi'
import { useAdminData } from '../data'
import { audit } from '../firebaseAdmin'

export function UserDetailPage() {
  const { uid = '' } = useParams()
  const { data, derived } = useAdminData()
  const stat = derived.userById.get(uid)

  useEffect(() => {
    if (stat) audit('view-user', `${stat.user.email} (${uid})`)
  }, [uid, stat])

  const t = today()
  const activity = useMemo(() => data.activity.filter((a) => a.uid === uid), [data.activity, uid])
  const records = useMemo(() => derived.records.filter((r) => r.authorUid === uid), [derived.records, uid])

  const dayCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of activity) m.set(a.date, (m.get(a.date) ?? 0) + Math.max(1, a.sessions ?? 0))
    for (const r of records) m.set(r.day, (m.get(r.day) ?? 0) + 1)
    return m
  }, [activity, records])

  const series = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const d = addDays(t, i - 29)
        const a = activity.find((x) => x.date === d)
        return { day: formatDate(d, 'en', { day: 'numeric', month: 'short' }), Minutes: a?.minutes ?? 0, Records: records.filter((r) => r.day === d).length }
      }),
    [activity, records, t],
  )

  const pages = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of activity) for (const [k, n] of Object.entries(a.pages ?? {})) m.set(k, (m.get(k) ?? 0) + n)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [activity])

  const byKind = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of records) m.set(r.kind, (m.get(r.kind) ?? 0) + 1)
    return [...m.entries()]
  }, [records])

  if (!stat) return <p className="text-slate-500">User not found. <Link to="/admin/users" className="font-bold text-brand-700">Back to users</Link></p>
  const u = stat.user
  const studies = data.studies.filter((s) => s.ownerUid === uid)
  const childName = (id: string) => derived.childById.get(id)?.child

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Users
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">{u.name || u.email}</h1>
          <p className="mt-1 text-slate-500">
            {u.email} · {u.mode === 'researcher' ? 'Researcher' : 'Family / carer'} · joined {fmtDate(u.createdAt)} · language {u.lang === 'hi' ? 'Hindi' : 'English'}
          </p>
        </div>
        <StatusBadge status={stat.status} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Last active" value={<span className="text-xl">{fmtAgo(stat.lastActive)}</span>} sub={fmtDateTime(stat.lastActive)} />
        <StatCard label="Active days (7 / 30)" value={`${stat.activeDays7} / ${stat.activeDays30}`} />
        <StatCard label="Sessions (30d)" value={stat.sessions30} />
        <StatCard label="Time in app (30d)" value={fmtMinutes(stat.minutes30)} />
        <StatCard label="Records (30d / all)" value={`${stat.records30} / ${stat.recordsTotal}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Days used (last 13 weeks)">
          <DayGrid counts={dayCounts} />
          <div className="mt-4 text-sm text-slate-600">
            <span className="font-semibold">Consent:</span> app {u.consent?.general ? `${u.consent.general.version}, ${fmtDate(u.consent.general.at)}` : 'not recorded'}
            {u.consent?.research && <> · research {u.consent.research.accepted ? 'yes' : 'no'} ({fmtDate(u.consent.research.at)})</>}
          </div>
        </Section>
        <Section title="Last 30 days">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={tick} interval={4} />
              <YAxis allowDecimals={false} tick={tick} width={30} />
              <Tooltip />
              <Bar dataKey="Minutes" fill="#35847b" />
              <Bar dataKey="Records" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title={u.mode === 'researcher' ? 'Studies' : 'Children'}>
          {u.mode === 'researcher' ? (
            studies.length ? (
              <ul className="space-y-2">
                {studies.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link to="/admin/studies" className="font-semibold hover:text-brand-700">{s.title}</Link>
                    <span className="text-xs text-slate-500">{data.participants.filter((p) => p.studyId === s.id && p.status !== 'withdrawn').length} enrolled</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No studies yet.</p>
            )
          ) : stat.childLinks.length ? (
            <ul className="space-y-2">
              {stat.childLinks.map((c) => (
                <li key={c.child.id} className="flex items-center justify-between gap-2">
                  <Link to={`/admin/patients/${c.child.id}`} className="font-semibold hover:text-brand-700">
                    {c.child.name} <span className="font-mono text-xs text-slate-400">{c.child.publicId}</span>
                  </Link>
                  <span className="text-xs text-slate-500">
                    {RELATION_LABEL[c.relation]?.en ?? c.relation}
                    {c.owner && ' · owner'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Not linked to any child.</p>
          )}
        </Section>
        <Section title="Screens opened">
          {pages.length ? (
            <div className="flex flex-wrap gap-1.5">
              {pages.map(([k, n]) => (
                <Badge key={k} className="bg-slate-50 text-slate-700 ring-slate-200">
                  {k} · {n}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No screen views recorded yet.</p>
          )}
        </Section>
        <Section title="What they record">
          {byKind.length ? (
            <div className="flex flex-wrap gap-1.5">
              {byKind.map(([k, n]) => (
                <Badge key={k} className="bg-brand-50 text-brand-700 ring-brand-200">
                  {k} · {n}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Nothing recorded.</p>
          )}
        </Section>
      </div>

      <Section title="Recent records">
        {records.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {records.slice(0, 40).map((r, i) => {
              const c = childName(r.childId)
              return (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="inline-block font-semibold first-letter:uppercase">{r.label}</span>
                    {c && (
                      <>
                        {' '}
                        for{' '}
                        <Link to={`/admin/patients/${c.id}`} className="text-brand-700 hover:underline">
                          {c.name}
                        </Link>
                      </>
                    )}
                  </span>
                  <span className="text-xs text-slate-500">{fmtDateTime(r.at)}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Nothing recorded yet.</p>
        )}
      </Section>
    </div>
  )
}
