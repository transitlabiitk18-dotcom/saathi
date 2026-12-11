import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, cx } from '../../components/ui'
import { RELATION_LABEL } from '../../lib/relations'
import { CsvButton, DataTable, SearchBox, Section, STATUS_HELP, StatusBadge, fmtAgo, fmtDate, fmtMinutes, type Column } from '../adminUi'
import { useAdminData, type UserStat, type UserStatus } from '../data'

const MODE_CLS = { individual: 'bg-brand-50 text-brand-700 ring-brand-200', researcher: 'bg-indigo-50 text-indigo-700 ring-indigo-200' }

export function UsersPage() {
  const { derived } = useAdminData()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'all' | 'individual' | 'researcher'>('all')
  const [status, setStatus] = useState<'all' | UserStatus>('all')

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return derived.userStats.filter(
      (u) =>
        (mode === 'all' || u.user.mode === mode) &&
        (status === 'all' || u.status === status) &&
        (!s || `${u.user.name} ${u.user.email} ${u.childLinks.map((c) => `${c.child.name} ${c.child.publicId}`).join(' ')}`.toLowerCase().includes(s)),
    )
  }, [derived.userStats, q, mode, status])

  const columns: Column<UserStat>[] = [
    {
      key: 'name',
      label: 'User',
      value: (u) => u.user.name,
      render: (u) => (
        <div className="min-w-0">
          <div className="font-semibold text-slate-800">{u.user.name || '—'}</div>
          <div className="text-xs text-slate-500">{u.user.email}</div>
        </div>
      ),
    },
    { key: 'email', label: 'Email', value: (u) => u.user.email, render: () => null },
    { key: 'mode', label: 'Mode', value: (u) => u.user.mode, render: (u) => <Badge className={MODE_CLS[u.user.mode] ?? ''}>{u.user.mode === 'researcher' ? 'Researcher' : 'Family / carer'}</Badge> },
    { key: 'status', label: 'Status', value: (u) => u.status, render: (u) => <StatusBadge status={u.status} /> },
    { key: 'joined', label: 'Joined', value: (u) => u.user.createdAt, render: (u) => fmtDate(u.user.createdAt) },
    { key: 'last', label: 'Last active', value: (u) => u.lastActive, render: (u) => fmtAgo(u.lastActive) },
    { key: 'days7', label: 'Days (7d)', align: 'right', value: (u) => u.activeDays7, render: (u) => u.activeDays7 },
    { key: 'days30', label: 'Days (30d)', align: 'right', value: (u) => u.activeDays30, render: (u) => u.activeDays30 },
    { key: 'sessions', label: 'Sessions (30d)', align: 'right', value: (u) => u.sessions30, render: (u) => u.sessions30 },
    { key: 'minutes', label: 'Time (30d)', align: 'right', value: (u) => u.minutes30, render: (u) => fmtMinutes(u.minutes30) },
    { key: 'records', label: 'Records (30d / all)', align: 'right', value: (u) => u.records30, render: (u) => `${u.records30} / ${u.recordsTotal}` },
    {
      key: 'children',
      label: 'Children / studies',
      value: (u) => (u.user.mode === 'researcher' ? `${u.studiesOwned} studies` : u.childLinks.map((c) => `${c.child.publicId} (${RELATION_LABEL[c.relation]?.en ?? c.relation})`).join('; ')),
      render: (u) =>
        u.user.mode === 'researcher' ? (
          <span className="text-slate-600">{u.studiesOwned} {u.studiesOwned === 1 ? 'study' : 'studies'}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {u.childLinks.map((c) => (
              <span key={c.child.id} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600" title={c.child.name}>
                {c.child.publicId} · {RELATION_LABEL[c.relation]?.en ?? c.relation}
              </span>
            ))}
            {u.childLinks.length === 0 && <span className="text-xs text-slate-400">none</span>}
          </div>
        ),
    },
  ]
  // Email is shown under the name; keep it as its own CSV column only.
  const visible = columns.filter((c) => c.key !== 'email')

  const filter = <T extends string>(value: T, current: T, set: (v: T) => void, label: string) => (
    <button
      key={value}
      onClick={() => set(value)}
      className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold ring-1', current === value ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Users</h1>
        <p className="mt-1 text-sm text-slate-500">{STATUS_HELP}. “Active” counts days the app was opened or something was recorded.</p>
      </div>
      <Section title={`${rows.length} of ${derived.userStats.length} users`} action={<CsvButton rows={rows} columns={columns} filename="au-care-users" />}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder="Search name, email, child or Child ID" />
          <div className="flex gap-1">
            {filter('all', mode, setMode, 'All')}
            {filter('individual', mode, setMode, 'Families / carers')}
            {filter('researcher', mode, setMode, 'Researchers')}
          </div>
          <div className="flex gap-1">
            {filter('all', status, setStatus, 'Any status')}
            {filter('active', status, setStatus, 'Active')}
            {filter('lapsing', status, setStatus, 'Lapsing')}
            {filter('inactive', status, setStatus, 'Inactive')}
            {filter('never', status, setStatus, 'Never')}
          </div>
        </div>
        <DataTable rows={rows} columns={visible} rowKey={(u) => u.user.uid} onRowClick={(u) => nav(`/admin/users/${u.user.uid}`)} initialSort={{ key: 'last', dir: 'desc' }} />
      </Section>
    </div>
  )
}
