import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../components/ui'
import { RELATION_LABEL } from '../../lib/relations'
import { Section, fmtDateTime } from '../adminUi'
import { useAdminData, type RecordRow } from '../data'

const KINDS: (RecordRow['kind'] | 'all')[] = ['all', 'sleep', 'mood', 'appetite', 'incident', 'assessment', 'session']
const PAGE = 100

/** Everything recorded in the app, newest first (who recorded what, for which child, when). */
export function ActivityPage() {
  const { derived } = useAdminData()
  const [kind, setKind] = useState<(typeof KINDS)[number]>('all')
  const [limit, setLimit] = useState(PAGE)
  const rows = useMemo(() => derived.records.filter((r) => kind === 'all' || r.kind === kind), [derived.records, kind])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Activity feed</h1>
        <p className="mt-1 text-sm text-slate-500">Every diary entry, incident, questionnaire and intervention session, newest first.</p>
      </div>
      <Section title={`${rows.length} records`}>
        <div className="mb-4 flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <button
              key={k}
              onClick={() => (setKind(k), setLimit(PAGE))}
              className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ring-1', kind === k ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}
            >
              {k}
            </button>
          ))}
        </div>
        <ul className="divide-y divide-slate-100 text-sm">
          {rows.slice(0, limit).map((r, i) => {
            const c = derived.childById.get(r.childId)?.child
            return (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link to={`/admin/users/${r.authorUid}`} className="font-semibold hover:text-brand-700">
                    {r.authorName}
                  </Link>{' '}
                  <span className="text-slate-500">({RELATION_LABEL[r.authorRelation]?.en ?? r.authorRelation})</span> · <span className="inline-block first-letter:uppercase">{r.label}</span>
                  {c && (
                    <>
                      {' '}
                      ·{' '}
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
        {rows.length > limit && (
          <button onClick={() => setLimit((l) => l + PAGE)} className="mt-3 w-full rounded-xl py-2 text-sm font-bold text-brand-700 hover:bg-brand-50">
            Show more
          </button>
        )}
      </Section>
    </div>
  )
}
