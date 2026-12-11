import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui'
import { Section, fmtAgo, fmtDate } from '../adminUi'
import { useAdminData } from '../data'

export function StudiesPage() {
  const { data, derived } = useAdminData()
  const [open, setOpen] = useState<string | null>(null)
  const studies = [...data.studies].sort((a, b) => b.createdAt - a.createdAt)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Studies</h1>
        <p className="mt-1 text-sm text-slate-500">All research studies and their participants.</p>
      </div>
      <Section title={`${studies.length} studies`}>
        {studies.length === 0 && <p className="text-sm text-slate-500">No studies yet.</p>}
        <ul className="divide-y divide-slate-100">
          {studies.map((s) => {
            const parts = data.participants.filter((p) => p.studyId === s.id)
            const count = (st: string) => parts.filter((p) => p.status === st).length
            const owner = derived.userById.get(s.ownerUid)
            const isOpen = open === s.id
            return (
              <li key={s.id} className="py-3">
                <button onClick={() => setOpen(isOpen ? null : s.id)} className="flex w-full flex-wrap items-center justify-between gap-3 text-left">
                  <span className="flex items-start gap-2">
                    {isOpen ? <ChevronDown className="mt-1 h-4 w-4" /> : <ChevronRight className="mt-1 h-4 w-4" />}
                    <span>
                      <span className="block font-bold text-slate-800">{s.title}</span>
                      <span className="block text-xs text-slate-500">
                        {owner?.user.name ?? s.ownerName} · created {fmtDate(s.createdAt)} · {s.durationWeeks} weeks · code <span className="font-mono">{s.code}</span>
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge className={s.active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}>{s.active ? 'Enrolment open' : 'Closed'}</Badge>
                    <span className="text-slate-600">{count('active')} active</span>
                    {count('withdrawalRequested') > 0 && <span className="font-bold text-amber-600">{count('withdrawalRequested')} withdrawal requests</span>}
                    <span className="text-slate-400">{count('withdrawn')} withdrawn</span>
                  </span>
                </button>
                {isOpen && (
                  <div className="ml-6 mt-3 rounded-xl bg-slate-50 p-3">
                    {s.description && <p className="mb-3 text-sm text-slate-600">{s.description}</p>}
                    <p className="mb-3 text-xs text-slate-500">Questionnaires: {s.instruments.join(', ') || '—'}</p>
                    {parts.length ? (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase text-slate-500">
                            <th className="py-1">Child</th>
                            <th>Status</th>
                            <th>Period</th>
                            <th>Enrolled by</th>
                            <th>Last record</th>
                          </tr>
                        </thead>
                        <tbody>
                          {parts.map((p) => {
                            const cs = derived.childById.get(p.childId)
                            return (
                              <tr key={p.childId} className="border-t border-slate-200">
                                <td className="py-1.5">
                                  <Link to={`/admin/patients/${p.childId}`} className="font-semibold text-brand-700 hover:underline">
                                    {cs?.child.name ?? '(deleted)'} <span className="font-mono text-xs text-slate-400">{p.childPublicId}</span>
                                  </Link>
                                </td>
                                <td>{p.status}</td>
                                <td>
                                  {p.startDate} → {p.endDate}
                                </td>
                                <td>{p.enrolledByName}</td>
                                <td>{fmtAgo(cs?.lastRecord)}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-sm text-slate-500">No participants yet.</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Section>
    </div>
  )
}
