import { ArrowDown, ArrowUp, Download } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Badge, Button, cx } from '../components/ui'
import { audit } from './firebaseAdmin'
import type { UserStatus } from './data'

export const tick = { fontSize: 12, fill: '#64748b' }

export function fmtAgo(ms: number | null | undefined): string {
  if (!ms) return '—'
  const s = (Date.now() - ms) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  const d = Math.floor(s / 86400)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

export function fmtDate(ms: number | null | undefined): string {
  return ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
}

export function fmtDateTime(ms: number | null | undefined): string {
  return ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'
}

export function fmtMinutes(m: number): string {
  if (!m) return '0'
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}

export function StatCard({ label, value, sub, tone = 'slate' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'slate' | 'brand' | 'amber' | 'rose' }) {
  const ring = { slate: 'ring-slate-100', brand: 'ring-brand-200', amber: 'ring-amber-200', rose: 'ring-rose-200' }[tone]
  return (
    <div className={cx('rounded-2xl bg-white p-4 shadow-soft ring-1', ring)}>
      <div className="text-sm font-semibold text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-extrabold text-slate-800">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

const STATUS: Record<UserStatus, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  lapsing: { label: 'Lapsing', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  inactive: { label: 'Inactive', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  never: { label: 'Never used', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
}

export function StatusBadge({ status }: { status: UserStatus }) {
  return <Badge className={STATUS[status].cls}>{STATUS[status].label}</Badge>
}

export const STATUS_HELP = 'Active: used in the last 7 days · Lapsing: 8–30 days · Inactive: over 30 days'

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100', className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-slate-800">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export interface Column<T> {
  key: string
  label: string
  render: (row: T) => ReactNode
  /** Value used for sorting and CSV export. */
  value?: (row: T) => string | number | null
  align?: 'right'
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  initialSort,
  empty = 'Nothing to show.',
}: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  initialSort?: { key: string; dir: 'asc' | 'desc' }
  empty?: string
}) {
  const [sort, setSort] = useState(initialSort ?? null)
  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    if (!col?.value) return rows
    const v = col.value
    return [...rows].sort((a, b) => {
      const x = v(a)
      const y = v(b)
      if (x === y) return 0
      if (x === null || x === undefined) return 1
      if (y === null || y === undefined) return -1
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.dir === 'asc' ? r : -r
    })
  }, [rows, columns, sort])

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            {columns.map((c) => (
              <th key={c.key} className={cx('whitespace-nowrap px-3 py-2 font-bold', c.align === 'right' && 'text-right')}>
                {c.value ? (
                  <button
                    className="inline-flex items-center gap-1 hover:text-slate-800"
                    onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 'desc' ? 'asc' : 'desc' }))}
                  >
                    {c.label}
                    {sort?.key === c.key && (sort.dir === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('border-b border-slate-100 last:border-0', onRowClick && 'cursor-pointer hover:bg-brand-50/50')}
            >
              {columns.map((c) => (
                <td key={c.key} className={cx('whitespace-nowrap px-3 py-2.5 align-middle', c.align === 'right' && 'text-right tabular-nums')}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length === 0 && <p className="py-8 text-center text-slate-500">{empty}</p>}
    </div>
  )
}

export function CsvButton<T>({ rows, columns, filename }: { rows: T[]; columns: Column<T>[]; filename: string }) {
  const download = () => {
    const cols = columns.filter((c) => c.value)
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v)
      // Neutralise spreadsheet formulas and quote everything.
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`
    }
    const csv = [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.value!(r))).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    audit('export', filename)
  }
  return (
    <Button variant="secondary" size="sm" onClick={download}>
      <Download className="h-4 w-4" /> CSV
    </Button>
  )
}

/** GitHub-style grid of the last N days; darker = more use. */
export function DayGrid({ counts, days = 91 }: { counts: Map<string, number>; days?: number }) {
  const cells: { day: string; n: number }[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    cells.push({ day: key, n: counts.get(key) ?? 0 })
  }
  const max = Math.max(1, ...cells.map((c) => c.n))
  const shade = (n: number) => (n === 0 ? 'bg-slate-100' : n / max > 0.66 ? 'bg-brand-600' : n / max > 0.33 ? 'bg-brand-400' : 'bg-brand-200')
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridAutoColumns: '14px' }}>
        {cells.map((c) => (
          <div key={c.day} title={`${c.day}: ${c.n}`} className={cx('h-3.5 w-3.5 rounded-sm', shade(c.n))} />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
        Less <span className="h-3 w-3 rounded-sm bg-slate-100" /> <span className="h-3 w-3 rounded-sm bg-brand-200" />
        <span className="h-3 w-3 rounded-sm bg-brand-400" /> <span className="h-3 w-3 rounded-sm bg-brand-600" /> More
      </div>
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-xl bg-white px-3.5 py-2 text-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-brand-400 sm:w-72"
    />
  )
}
