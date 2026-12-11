import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cx } from '../../components/ui'
import { ageLabel } from '../../lib/dates'
import { CsvButton, DataTable, SearchBox, Section, fmtAgo, fmtDate, type Column } from '../adminUi'
import { useAdminData, type ChildStat } from '../data'

export function PatientsPage() {
  const { data, derived } = useAdminData()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'study' | 'quiet'>('all')
  const userName = useMemo(() => new Map(data.users.map((u) => [u.uid, u.name || u.email])), [data.users])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return derived.childStats.filter((c) => {
      if (filter === 'study' && !c.study) return false
      if (filter === 'quiet' && c.lastRecord && Date.now() - c.lastRecord <= 14 * 86400000) return false
      if (!s) return true
      return `${c.child.name} ${c.child.publicId} ${c.child.diagnosis} ${c.child.centre ?? ''} ${c.child.school ?? ''} ${userName.get(c.child.ownerUid) ?? ''}`.toLowerCase().includes(s)
    })
  }, [derived.childStats, q, filter, userName])

  const columns: Column<ChildStat>[] = [
    {
      key: 'name',
      label: 'Child',
      value: (c) => c.child.name,
      render: (c) => (
        <div>
          <div className="font-semibold text-slate-800">{c.child.name}</div>
          <div className="font-mono text-xs text-slate-400">{c.child.publicId}</div>
        </div>
      ),
    },
    { key: 'publicId', label: 'Child ID', value: (c) => c.child.publicId, render: () => null },
    { key: 'age', label: 'Age', value: (c) => c.child.dob, render: (c) => (c.child.dob ? ageLabel(c.child.dob, 'en') : '—') },
    { key: 'gender', label: 'Gender', value: (c) => c.child.gender, render: (c) => <span className="capitalize">{c.child.gender}</span> },
    { key: 'diagnosis', label: 'Diagnosis', value: (c) => c.child.diagnosis, render: (c) => <span className="text-slate-600">{c.child.diagnosis || '—'}</span> },
    { key: 'owner', label: 'Registered by', value: (c) => userName.get(c.child.ownerUid) ?? '', render: (c) => userName.get(c.child.ownerUid) ?? '—' },
    { key: 'team', label: 'Care team', align: 'right', value: (c) => c.child.memberUids?.length ?? 0, render: (c) => c.child.memberUids?.length ?? 0 },
    { key: 'study', label: 'Study', value: (c) => c.study?.title ?? '', render: (c) => (c.study ? <span className="text-indigo-700">{c.study.title}</span> : <span className="text-slate-400">—</span>) },
    { key: 'r7', label: 'Records (7d)', align: 'right', value: (c) => c.records7, render: (c) => <span className={cx(c.records7 === 0 && 'text-amber-600')}>{c.records7}</span> },
    { key: 'days30', label: 'Days tracked (30d)', align: 'right', value: (c) => c.trackedDays30, render: (c) => `${c.trackedDays30}/30` },
    { key: 'last', label: 'Last record', value: (c) => c.lastRecord, render: (c) => fmtAgo(c.lastRecord) },
    { key: 'assess', label: 'Questionnaires', align: 'right', value: (c) => c.assessments, render: (c) => c.assessments },
    { key: 'iv', label: 'Active interventions', align: 'right', value: (c) => c.activeInterventions, render: (c) => c.activeInterventions },
    { key: 'inc', label: 'Incidents (30d)', align: 'right', value: (c) => c.incidents30, render: (c) => <span className={cx(c.incidents30 > 0 && 'font-bold text-rose-600')}>{c.incidents30}</span> },
    { key: 'created', label: 'Registered', value: (c) => c.child.createdAt, render: (c) => fmtDate(c.child.createdAt) },
  ]
  const visible = columns.filter((c) => c.key !== 'publicId' && c.key !== 'created')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Patients</h1>
        <p className="mt-1 text-sm text-slate-500">Every child profile, with how regularly their care team records.</p>
      </div>
      <Section title={`${rows.length} of ${derived.childStats.length} children`} action={<CsvButton rows={rows} columns={columns} filename="au-care-patients" />}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder="Search name, Child ID, diagnosis, centre" />
          {(
            [
              ['all', 'All'],
              ['study', 'In a study'],
              ['quiet', 'No records 14+ days'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => setFilter(v)}
              className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold ring-1', filter === v ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}
            >
              {l}
            </button>
          ))}
        </div>
        <DataTable rows={rows} columns={visible} rowKey={(c) => c.child.id} onRowClick={(c) => nav(`/admin/patients/${c.child.id}`)} initialSort={{ key: 'last', dir: 'desc' }} />
      </Section>
    </div>
  )
}
