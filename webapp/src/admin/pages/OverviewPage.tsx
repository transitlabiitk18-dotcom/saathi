import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, formatDate, today } from '../../lib/dates'
import { Section, StatCard, StatusBadge, fmtAgo, fmtMinutes, tick } from '../adminUi'
import { useAdminData } from '../data'

const KIND_COLOR: Record<string, string> = {
  sleep: '#6366f1',
  mood: '#f59e0b',
  appetite: '#84cc16',
  incident: '#e11d48',
  assessment: '#0ea5e9',
  session: '#35847b',
}

const short = (d: string) => formatDate(d, 'en', { day: 'numeric', month: 'short' })

export function OverviewPage() {
  const { data, derived } = useAdminData()
  const t = today()

  const stats = useMemo(() => {
    const u = derived.userStats
    const individuals = u.filter((x) => x.user.mode === 'individual')
    const researchers = u.filter((x) => x.user.mode === 'researcher')
    const active = (days: number) => {
      const from = addDays(t, -(days - 1))
      return u.filter((x) => [...x.days].some((d) => d >= from)).length
    }
    const d30 = addDays(t, -29)
    const act30 = data.activity.filter((a) => a.date >= d30)
    const activeUsers30 = new Set(act30.map((a) => a.uid)).size
    const minutes30 = act30.reduce((s, a) => s + (a.minutes ?? 0), 0)
    return {
      individuals: individuals.length,
      researchers: researchers.length,
      dau: active(1),
      wau: active(7),
      mau: active(30),
      childrenTracked7: derived.childStats.filter((c) => c.records7 > 0).length,
      activeStudies: data.studies.filter((s) => s.active).length,
      enrolled: data.participants.filter((p) => p.status !== 'withdrawn').length,
      records30: derived.records.filter((r) => r.day >= d30).length,
      avgMinutes: activeUsers30 ? Math.round(minutes30 / activeUsers30) : 0,
    }
  }, [data, derived, t])

  const days30 = useMemo(() => Array.from({ length: 30 }, (_, i) => addDays(t, i - 29)), [t])

  const dauSeries = useMemo(() => {
    const modeOf = new Map(data.users.map((u) => [u.uid, u.mode]))
    return days30.map((d) => {
      let fam = 0
      let res = 0
      for (const [uid, set] of derived.activeDaysByUser) {
        if (!set.has(d)) continue
        if (modeOf.get(uid) === 'researcher') res++
        else fam++
      }
      return { day: short(d), Families: fam, Researchers: res }
    })
  }, [days30, data.users, derived.activeDaysByUser])

  const recordSeries = useMemo(
    () =>
      days30.map((d) => {
        const row: Record<string, string | number> = { day: short(d) }
        for (const k of Object.keys(KIND_COLOR)) row[k] = 0
        for (const r of derived.records) if (r.day === d) row[r.kind] = Number(row[r.kind]) + 1
        return row
      }),
    [days30, derived.records],
  )

  const signups = useMemo(() => {
    const weeks = Array.from({ length: 12 }, (_, i) => addDays(t, -7 * (11 - i) - 6))
    return weeks.map((start) => {
      const end = addDays(start, 6)
      const inWeek = data.users.filter((u) => {
        const d = new Date(u.createdAt)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        return key >= start && key <= end
      })
      return { week: short(start), Families: inWeek.filter((u) => u.mode === 'individual').length, Researchers: inWeek.filter((u) => u.mode === 'researcher').length }
    })
  }, [data.users, t])

  const { hours, pages } = useMemo(() => {
    const d30 = addDays(t, -29)
    const h = Array.from({ length: 24 }, (_, i) => ({ hour: `${i}`, Sessions: 0 }))
    const p = new Map<string, number>()
    for (const a of data.activity) {
      if (a.date < d30) continue
      for (const [k, n] of Object.entries(a.hours ?? {})) if (h[Number(k)]) h[Number(k)].Sessions += n
      for (const [k, n] of Object.entries(a.pages ?? {})) p.set(k, (p.get(k) ?? 0) + n)
    }
    return { hours: h, pages: [...p.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([page, Views]) => ({ page, Views })) }
  }, [data.activity, t])

  const topUsers = [...derived.userStats].sort((a, b) => b.activeDays30 - a.activeDays30 || b.records30 - a.records30).slice(0, 8)
  const quiet = derived.childStats
    .filter((c) => !c.lastRecord || Date.now() - c.lastRecord > 14 * 86400000)
    .sort((a, b) => (a.lastRecord ?? 0) - (b.lastRecord ?? 0))
    .slice(0, 8)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Overview</h1>
        <p className="mt-1 text-slate-500">Who is using Au-Care, how often, and what is being recorded.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Users" value={data.users.length} sub={`${stats.individuals} families/carers · ${stats.researchers} researchers`} />
        <StatCard label="Active today" value={stats.dau} tone="brand" />
        <StatCard label="Active, last 7 days" value={stats.wau} tone="brand" sub={data.users.length ? `${Math.round((stats.wau / data.users.length) * 100)}% of users` : undefined} />
        <StatCard label="Active, last 30 days" value={stats.mau} sub={`avg ${fmtMinutes(stats.avgMinutes)} in app per active user`} />
        <StatCard label="Records, last 30 days" value={stats.records30} sub="diaries, incidents, questionnaires, sessions" />
        <StatCard label="Patients (children)" value={data.children.length} />
        <StatCard label="Tracked this week" value={stats.childrenTracked7} sub={`of ${data.children.length} children`} tone={stats.childrenTracked7 ? 'brand' : 'amber'} />
        <StatCard label="Active studies" value={stats.activeStudies} sub={`${data.studies.length} in total`} />
        <StatCard label="Enrolled participants" value={stats.enrolled} />
        <StatCard label="Active interventions" value={data.interventions.filter((i) => i.status === 'active').length} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Daily active users (30 days)">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={dauSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={tick} interval={4} />
              <YAxis allowDecimals={false} tick={tick} width={30} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="Families" stackId="1" stroke="#35847b" fill="#acd7d1" />
              <Area type="monotone" dataKey="Researchers" stackId="1" stroke="#6366f1" fill="#c7d2fe" />
            </AreaChart>
          </ResponsiveContainer>
        </Section>
        <Section title="Records per day (30 days)">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={recordSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={tick} interval={4} />
              <YAxis allowDecimals={false} tick={tick} width={30} />
              <Tooltip />
              <Legend />
              {Object.entries(KIND_COLOR).map(([k, c]) => (
                <Bar key={k} dataKey={k} stackId="r" fill={c} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </Section>
        <Section title="New sign-ups per week">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={signups}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" tick={tick} />
              <YAxis allowDecimals={false} tick={tick} width={30} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Families" stackId="s" fill="#35847b" />
              <Bar dataKey="Researchers" stackId="s" fill="#6366f1" />
            </BarChart>
          </ResponsiveContainer>
        </Section>
        <Section title="When people open the app (hour of day, 30 days)">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={hours}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="hour" tick={tick} interval={2} />
              <YAxis allowDecimals={false} tick={tick} width={30} />
              <Tooltip labelFormatter={(h) => `${h}:00–${h}:59`} />
              <Bar dataKey="Sessions" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Most used screens (30 days)">
          {pages.length ? (
            <ResponsiveContainer width="100%" height={Math.max(160, pages.length * 28)}>
              <BarChart data={pages} layout="vertical" margin={{ left: 10 }}>
                <XAxis type="number" allowDecimals={false} tick={tick} />
                <YAxis type="category" dataKey="page" tick={tick} width={90} />
                <Tooltip />
                <Bar dataKey="Views" fill="#35847b" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-500">No screen views recorded yet. Usage tracking starts once users open the updated app.</p>
          )}
        </Section>
        <Section title="Most active users (30 days)" action={<Link to="/admin/users" className="text-sm font-bold text-brand-700">All users →</Link>}>
          <ul className="divide-y divide-slate-100">
            {topUsers.map((u) => (
              <li key={u.user.uid}>
                <Link to={`/admin/users/${u.user.uid}`} className="flex items-center justify-between gap-2 py-2 hover:text-brand-700">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{u.user.name || u.user.email}</span>
                    <span className="block text-xs text-slate-500">{u.activeDays30} active days · {u.records30} records</span>
                  </span>
                  <StatusBadge status={u.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Children with no records for 14+ days" action={<Link to="/admin/patients" className="text-sm font-bold text-brand-700">All →</Link>}>
          {quiet.length ? (
            <ul className="divide-y divide-slate-100">
              {quiet.map((c) => (
                <li key={c.child.id}>
                  <Link to={`/admin/patients/${c.child.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-brand-700">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {c.child.name} <span className="font-mono text-xs text-slate-400">{c.child.publicId}</span>
                      </span>
                      <span className="block text-xs text-slate-500">{c.study ? `In study: ${c.study.title}` : 'Not in a study'}</span>
                    </span>
                    <span className="whitespace-nowrap text-xs text-slate-500">{c.lastRecord ? fmtAgo(c.lastRecord) : 'never'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Every child has a record in the last 14 days.</p>
          )}
        </Section>
      </div>
    </div>
  )
}
