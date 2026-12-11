import { Activity, FlaskConical, LayoutDashboard, LogOut, RefreshCw, ScrollText, ShieldCheck, Baby, Users } from 'lucide-react'
import { NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { cx } from '../components/ui'
import { AdminAuthProvider, useAdminAuth } from './AdminAuth'
import { AdminDataProvider, useAdminData } from './data'
import { fmtAgo } from './adminUi'
import { ActivityPage } from './pages/ActivityPage'
import { AuditPage } from './pages/AuditPage'
import { OverviewPage } from './pages/OverviewPage'
import { PatientDetailPage } from './pages/PatientDetailPage'
import { PatientsPage } from './pages/PatientsPage'
import { StudiesPage } from './pages/StudiesPage'
import { UserDetailPage } from './pages/UserDetailPage'
import { UsersPage } from './pages/UsersPage'

/** Department admin panel, mounted at /admin. Not linked from anywhere in the family or researcher app. */
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <AdminDataProvider>
        <Routes>
          <Route element={<AdminShell />}>
            <Route index element={<OverviewPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:uid" element={<UserDetailPage />} />
            <Route path="patients" element={<PatientsPage />} />
            <Route path="patients/:childId" element={<PatientDetailPage />} />
            <Route path="studies" element={<StudiesPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
        </Routes>
      </AdminDataProvider>
    </AdminAuthProvider>
  )
}

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/patients', label: 'Patients', icon: Baby },
  { to: '/admin/studies', label: 'Studies', icon: FlaskConical },
  { to: '/admin/activity', label: 'Activity feed', icon: Activity },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
]

function AdminShell() {
  const { user, signOutAdmin } = useAdminAuth()
  const { data, refresh, refreshing } = useAdminData()
  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-slate-950 px-3 py-5 text-slate-300 md:flex">
        <div className="flex items-center gap-2 px-2 text-white">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <div className="font-extrabold leading-tight">Au-Care Admin</div>
            <div className="text-xs text-slate-400">IIT Kanpur</div>
          </div>
        </div>
        <nav className="mt-8 flex-1 space-y-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5')}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-2 pt-4 text-xs">
          <div className="truncate text-slate-400">{user?.email}</div>
          <button onClick={() => signOutAdmin()} className="mt-2 flex items-center gap-2 font-semibold text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur md:ml-60">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <nav className="flex gap-1 overflow-x-auto md:hidden">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) => cx('whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold', isActive ? 'bg-slate-900 text-white' : 'text-slate-600')}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden text-sm text-slate-500 md:block">Data loaded {fmtAgo(data.loadedAt)}</div>
          <div className="flex items-center gap-2">
            <button
              onClick={refresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={cx('h-4 w-4', refreshing && 'animate-spin')} /> Refresh
            </button>
            <button onClick={() => signOutAdmin()} className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 md:ml-60">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
