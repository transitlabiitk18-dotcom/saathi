import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, cx } from '../../components/ui'
import { BAND_STYLE, DOMAIN_BY_ID, bandFor } from '../../content/domains'
import { ATEC_TOTAL_MAX, interpretMchat } from '../../content/instruments'
import { INTERVENTION_BY_ID } from '../../content/interventions'
import { ageLabel } from '../../lib/dates'
import { RELATION_LABEL } from '../../lib/relations'
import type { Assessment } from '../../lib/types'
import { DataTable, DayGrid, Section, StatCard, fmtAgo, fmtDate, fmtDateTime, type Column } from '../adminUi'
import { useAdminData, type WithChild } from '../data'
import { audit } from '../firebaseAdmin'

const INSTRUMENT = { checklist: 'Domain screening', atec: 'ATEC', mchat: 'Checklist 1' } as const
const SEVERITY_CLS = { mild: 'bg-amber-50 text-amber-700 ring-amber-200', moderate: 'bg-orange-50 text-orange-700 ring-orange-200', severe: 'bg-rose-50 text-rose-700 ring-rose-200' }

function AssessmentSummary({ a }: { a: Assessment }) {
  if (a.instrument === 'checklist' && a.domainScores) {
    const flagged = Object.entries(a.domainScores)
      .filter(([, s]) => bandFor(s) !== 'typical')
      .sort((x, y) => y[1] - x[1])
    if (!flagged.length) return <span className="text-emerald-700">All domains Low</span>
    return (
      <div className="flex flex-wrap gap-1">
        {flagged.map(([d, s]) => (
          <Badge key={d} className={BAND_STYLE[bandFor(s)].cls}>
            {DOMAIN_BY_ID[d]?.name.en ?? d} {s}%
          </Badge>
        ))}
      </div>
    )
  }
  if (a.instrument === 'atec') return <span>Total {a.totalScore} / {ATEC_TOTAL_MAX}</span>
  if (a.instrument === 'mchat' && a.totalScore !== undefined) return <span>Score {a.totalScore} / 20 · {interpretMchat(a.totalScore).label.en}</span>
  return <span>—</span>
}

export function PatientDetailPage() {
  const { childId = '' } = useParams()
  const { data, derived } = useAdminData()
  const stat = derived.childById.get(childId)

  useEffect(() => {
    if (stat) audit('view-patient', `${stat.child.publicId} (${childId})`)
  }, [childId, stat])

  const records = useMemo(() => derived.records.filter((r) => r.childId === childId), [derived.records, childId])
  const assessments = useMemo(() => data.assessments.filter((a) => a.childId === childId).sort((a, b) => b.createdAt - a.createdAt), [data.assessments, childId])
  const interventions = useMemo(() => data.interventions.filter((i) => i.childId === childId).sort((a, b) => b.createdAt - a.createdAt), [data.interventions, childId])
  const incidents = useMemo(() => data.incidents.filter((i) => i.childId === childId).sort((a, b) => b.createdAt - a.createdAt), [data.incidents, childId])
  const tasks = useMemo(() => data.tasks.filter((t) => t.childId === childId).sort((a, b) => b.createdAt - a.createdAt), [data.tasks, childId])
  const participations = data.participants.filter((p) => p.childId === childId)

  const dayCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of data.entries) if (e.childId === childId) m.set(e.date, (m.get(e.date) ?? 0) + 1)
    return m
  }, [data.entries, childId])

  if (!stat) return <p className="text-slate-500">Child not found. <Link to="/admin/patients" className="font-bold text-brand-700">Back to patients</Link></p>
  const c = stat.child
  const members = Object.entries(c.members ?? {}).filter(([uid]) => c.memberUids?.includes(uid))

  const assessmentCols: Column<WithChild<Assessment>>[] = [
    { key: 'date', label: 'Date', value: (a) => a.date, render: (a) => a.date },
    { key: 'inst', label: 'Questionnaire', value: (a) => a.instrument, render: (a) => INSTRUMENT[a.instrument] ?? a.instrument },
    { key: 'phase', label: 'Phase', value: (a) => a.phase, render: (a) => (a.phase === 'pre' ? 'Pre' : 'Post') },
    { key: 'by', label: 'By', value: (a) => a.authorName, render: (a) => `${a.authorName} (${RELATION_LABEL[a.authorRelation]?.en ?? a.authorRelation})` },
    { key: 'result', label: 'Result', render: (a) => <AssessmentSummary a={a} /> },
  ]

  return (
    <div className="space-y-6">
      <Link to="/admin/patients" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Patients
      </Link>
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">
          {c.name} <span className="font-mono text-lg text-slate-400">{c.publicId}</span>
        </h1>
        <p className="mt-1 text-slate-500">
          {c.dob ? ageLabel(c.dob, 'en') : '—'} · <span className="capitalize">{c.gender}</span> · {c.primaryLanguage || '—'} · diagnosis: {c.diagnosis || '—'}
          {c.diagnosisAge && ` (at ${c.diagnosisAge})`} · registered {fmtDate(c.createdAt)}
        </p>
        {(c.centre || c.school) && (
          <p className="text-sm text-slate-500">
            {c.centre && <>Centre: {c.centre} </>}
            {c.school && <>· School: {c.school}</>}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Last record" value={<span className="text-xl">{fmtAgo(stat.lastRecord)}</span>} sub={fmtDateTime(stat.lastRecord)} />
        <StatCard label="Days tracked (30d)" value={`${stat.trackedDays30}/30`} tone={stat.trackedDays30 >= 15 ? 'brand' : 'amber'} />
        <StatCard label="Records (7d / 30d / all)" value={<span className="text-2xl">{`${stat.records7} / ${stat.records30} / ${stat.recordsTotal}`}</span>} />
        <StatCard label="Active interventions" value={stat.activeInterventions} />
        <StatCard label="Incidents (30d)" value={stat.incidents30} tone={stat.incidents30 ? 'rose' : 'slate'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Daily tracking (last 13 weeks)">
          <DayGrid counts={dayCounts} />
          <p className="mt-2 text-xs text-slate-500">Darker = more sleep / mood / appetite entries that day, across the care team.</p>
        </Section>
        <Section title="Care team">
          <ul className="divide-y divide-slate-100">
            {members.map(([uid, m]) => {
              const u = derived.userById.get(uid)
              const mine = records.filter((r) => r.authorUid === uid)
              return (
                <li key={uid} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <Link to={`/admin/users/${uid}`} className="block truncate font-semibold hover:text-brand-700">
                      {u?.user.name || m.name}
                    </Link>
                    <span className="block text-xs text-slate-500">
                      {RELATION_LABEL[m.relation]?.en ?? m.relation}
                      {uid === c.ownerUid && ' · owner'} · joined {fmtDate(m.joinedAt)}
                    </span>
                  </span>
                  <span className="text-right text-xs text-slate-500">
                    {mine.length} records
                    <br />
                    last {fmtAgo(mine[0]?.at)}
                  </span>
                </li>
              )
            })}
          </ul>
          {participations.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
              <div className="mb-1 font-bold text-slate-700">Studies</div>
              {participations.map((p) => (
                <div key={p.studyId} className="flex justify-between gap-2">
                  <span>{derived.studyById.get(p.studyId)?.title ?? p.studyId}</span>
                  <span className="text-slate-500">
                    {p.status} · {p.startDate} → {p.endDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      <Section title={`Questionnaires (${assessments.length})`}>
        <DataTable rows={assessments} columns={assessmentCols} rowKey={(a) => a.id} empty="No questionnaires taken." />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={`Interventions (${interventions.length})`}>
          {interventions.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {interventions.map((i) => {
                const tpl = i.templateId ? INTERVENTION_BY_ID[i.templateId] : null
                const sessions = data.logs.filter((l) => l.interventionId === i.id && l.childId === childId).length
                return (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-semibold">
                        {tpl ? `${tpl.emoji} ${tpl.title.en}` : i.custom?.title ?? '—'}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {i.source} · {i.startDate} → {i.endDate} · {sessions} sessions logged
                      </span>
                    </span>
                    <Badge
                      className={cx(
                        i.status === 'active' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : i.status === 'completed' ? 'bg-slate-100 text-slate-600 ring-slate-200' : 'bg-rose-50 text-rose-600 ring-rose-200',
                      )}
                    >
                      {i.status}
                    </Badge>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">None.</p>
          )}
        </Section>
        <Section title={`Incidents (${incidents.length})`}>
          {incidents.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {incidents.slice(0, 15).map((i) => (
                <li key={i.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{i.what || '—'}</span>
                    <Badge className={SEVERITY_CLS[i.severity]}>{i.severity}</Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    {i.date} {i.time} · {i.authorName} ({RELATION_LABEL[i.authorRelation]?.en ?? i.authorRelation})
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">None recorded.</p>
          )}
        </Section>
      </div>

      {tasks.length > 0 && (
        <Section title={`Researcher tasks (${tasks.length})`}>
          <ul className="divide-y divide-slate-100 text-sm">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-semibold">{t.title}</span>
                  <span className="block text-xs text-slate-500">
                    due {t.dueDate} · for {t.assignedToName ?? 'anyone in the care team'}
                    {t.completedByName && ` · done by ${t.completedByName}`}
                  </span>
                </span>
                <Badge className={t.status === 'done' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}>{t.status}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Recent activity">
        <ul className="divide-y divide-slate-100 text-sm">
          {records.slice(0, 30).map((r, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <span className="inline-block font-semibold first-letter:uppercase">{r.label}</span> by {r.authorName} ({RELATION_LABEL[r.authorRelation]?.en ?? r.authorRelation})
              </span>
              <span className="text-xs text-slate-500">{fmtDateTime(r.at)}</span>
            </li>
          ))}
          {records.length === 0 && <li className="py-2 text-slate-500">Nothing recorded yet.</li>}
        </ul>
      </Section>
    </div>
  )
}
