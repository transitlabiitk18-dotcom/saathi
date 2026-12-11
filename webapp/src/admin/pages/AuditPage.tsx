import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { Spinner } from '../../components/ui'
import { Section, fmtDateTime } from '../adminUi'
import type { AuditRow } from '../data'
import { adminDb } from '../firebaseAdmin'

const LABEL: Record<string, string> = {
  'sign-in': 'Signed in',
  'sign-out': 'Signed out',
  'view-user': 'Opened user',
  'view-patient': 'Opened patient',
  export: 'Downloaded CSV',
}

/** Who used the admin panel and what they opened. Entries can't be edited or deleted from the app. */
export function AuditPage() {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    getDocs(query(collection(adminDb, 'adminLog'), orderBy('at', 'desc'), limit(500)))
      .then((s) => setRows(s.docs.map((d) => ({ ...(d.data() as Omit<AuditRow, 'id'>), id: d.id }))))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">Audit log</h1>
        <p className="mt-1 text-sm text-slate-500">Admin sign-ins, records opened and downloads (latest 500). Append-only.</p>
      </div>
      <Section title="Admin access">
        {error && <p className="text-sm text-rose-600">{error}</p>}
        {!rows && !error && <Spinner />}
        {rows && (
          <ul className="divide-y divide-slate-100 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <span className="font-semibold">{r.email}</span> · {LABEL[r.action] ?? r.action}
                  {r.target && <span className="text-slate-500"> · {r.target}</span>}
                </span>
                <span className="text-xs text-slate-500">{fmtDateTime(r.at)}</span>
              </li>
            ))}
            {rows.length === 0 && <li className="py-2 text-slate-500">No entries yet.</li>}
          </ul>
        )}
      </Section>
    </div>
  )
}
