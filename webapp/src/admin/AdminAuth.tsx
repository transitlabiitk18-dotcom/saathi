import { onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { Lock, ShieldCheck } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button, ErrorText, Field, Input } from '../components/ui'
import { adminAuth, adminDb, audit } from './firebaseAdmin'

const IDLE_LIMIT_MS = 15 * 60 * 1000 // sign out after 15 minutes without activity
const MAX_FAILS = 5
const LOCK_MS = 10 * 60 * 1000
const FAIL_KEY = 'adminLoginFails'

type Status = 'loading' | 'signedOut' | 'admin'

interface AdminAuthState {
  status: Status
  user: User | null
  signOutAdmin: (reason?: string) => Promise<void>
}

const Ctx = createContext<AdminAuthState | null>(null)

export function useAdminAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAdminAuth outside provider')
  return v
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [notice, setNotice] = useState('')
  const idleTimer = useRef<number>()

  const signOutAdmin = useCallback(async (reason?: string) => {
    if (adminAuth.currentUser) audit('sign-out', reason ?? '')
    await signOut(adminAuth)
    sessionStorage.removeItem('adminSignedIn')
    if (reason) setNotice(reason)
  }, [])

  useEffect(
    () =>
      onAuthStateChanged(adminAuth, async (u) => {
        if (!u) {
          setUser(null)
          setStatus('signedOut')
          return
        }
        // The rules only let a user read their own admins/{uid} doc, and only admins have one.
        const ok = await getDoc(doc(adminDb, 'admins', u.uid))
          .then((d) => d.exists())
          .catch(() => false)
        if (!ok) {
          await signOut(adminAuth)
          setNotice('This account does not have admin access.')
          setUser(null)
          setStatus('signedOut')
          return
        }
        if (!sessionStorage.getItem('adminSignedIn')) {
          sessionStorage.setItem('adminSignedIn', '1')
          audit('sign-in')
        }
        setUser(u)
        setStatus('admin')
      }),
    [],
  )

  // Idle timeout.
  useEffect(() => {
    if (status !== 'admin') return
    const reset = () => {
      window.clearTimeout(idleTimer.current)
      idleTimer.current = window.setTimeout(() => signOutAdmin('You were signed out after 15 minutes of inactivity.'), IDLE_LIMIT_MS)
    }
    reset()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      window.clearTimeout(idleTimer.current)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [status, signOutAdmin])

  // Keep the admin pages out of search engines.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const title = document.title
    document.title = 'Au-Care Admin'
    return () => {
      meta.remove()
      document.title = title
    }
  }, [])

  if (status === 'loading') return <div className="grid min-h-screen place-items-center bg-slate-950 text-slate-400">Checking access…</div>
  if (status === 'signedOut') return <AdminLogin notice={notice} clearNotice={() => setNotice('')} />
  return <Ctx.Provider value={{ status, user, signOutAdmin }}>{children}</Ctx.Provider>
}

function readFails(): { n: number; until: number } {
  try {
    return JSON.parse(localStorage.getItem(FAIL_KEY) ?? '') as { n: number; until: number }
  } catch {
    return { n: 0, until: 0 }
  }
}

function AdminLogin({ notice, clearNotice }: { notice: string; clearNotice: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')
    clearNotice()
    const fails = readFails()
    if (fails.until > Date.now()) {
      setError(`Too many failed attempts. Try again in ${Math.ceil((fails.until - Date.now()) / 60000)} min.`)
      return
    }
    setBusy(true)
    try {
      await signInWithEmailAndPassword(adminAuth, email.trim(), password)
      localStorage.removeItem(FAIL_KEY)
    } catch (err) {
      const n = fails.n + 1
      localStorage.setItem(FAIL_KEY, JSON.stringify(n >= MAX_FAILS ? { n: 0, until: Date.now() + LOCK_MS } : { n, until: 0 }))
      const code = (err as { code?: string }).code
      // Same message whether the email exists or not.
      setError(code === 'auth/too-many-requests' ? 'Too many attempts. Please wait and try again.' : 'Incorrect email or password.')
    } finally {
      setBusy(false)
      setPassword('')
    }
  }

  const reset = async () => {
    if (!email.trim()) return setError('Enter your email first.')
    await sendPasswordResetEmail(adminAuth, email.trim()).catch(() => {})
    setInfo('If this is an admin account, a reset link has been sent.')
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3 text-white">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-600">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <div className="text-xl font-extrabold">Au-Care Admin</div>
            <div className="text-sm text-slate-400">Department access only</div>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <Field label="Admin email">
            <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          </Field>
          <Field label="Password">
            <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <ErrorText>{error || (notice && <span>{notice}</span>)}</ErrorText>
          {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{info}</p>}
          <Button type="submit" className="w-full" loading={busy}>
            <Lock className="h-4 w-4" /> Sign in
          </Button>
          <button type="button" onClick={reset} className="w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-700">
            Forgot password?
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">Sessions end when the tab closes or after 15 minutes idle. Access is logged.</p>
      </div>
    </div>
  )
}
