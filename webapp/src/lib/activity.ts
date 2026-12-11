import { collection, deleteDoc, getDocs, increment, query, setDoc, doc, where } from 'firebase/firestore'
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { db } from './firebase'
import { today } from './dates'
import type { Mode } from './types'

/**
 * Usage tracking for the admin panel. Each signed-in user writes one document per day,
 * activity/{uid}_{date}: sessions opened, active minutes, hours of day used and pages opened.
 * It stores no answers or child data. Writes are batched (at most one every few minutes per user).
 */

const SESSION_GAP_MS = 30 * 60 * 1000 // a return after 30 idle minutes starts a new session
const BEAT_MS = 60 * 1000 // count a minute while the tab is visible and the user did something
const FLUSH_MS = 5 * 60 * 1000

export interface ActivityDay {
  id: string
  uid: string
  date: string
  mode: Mode
  sessions: number
  minutes: number
  hours?: Record<string, number>
  pages?: Record<string, number>
  lastAt: number
}

function pageKey(pathname: string): string {
  const seg = pathname.split('/').filter(Boolean)
  if (seg.length === 0) return 'home'
  if (seg[0] === 'studies' && seg.length > 1) return seg.includes('p') ? 'participant' : 'study'
  return seg[0].replace(/[^a-z0-9_-]/gi, '').slice(0, 30) || 'other'
}

export function useActivityTracker(uid: string, mode: Mode) {
  const { pathname } = useLocation()
  const pending = useRef({ sessions: 0, minutes: 0, pages: {} as Record<string, number>, hours: {} as Record<string, number> })
  const lastInteraction = useRef(Date.now())
  const lastSeen = useRef(0)

  useEffect(() => {
    const p = pending.current
    const flush = () => {
      if (!p.sessions && !p.minutes && !Object.keys(p.pages).length) return
      const date = today()
      const data: Record<string, unknown> = { uid, date, mode, lastAt: Date.now(), sessions: increment(p.sessions), minutes: increment(p.minutes) }
      const hours: Record<string, unknown> = {}
      for (const [h, n] of Object.entries(p.hours)) hours[h] = increment(n)
      const pages: Record<string, unknown> = {}
      for (const [k, n] of Object.entries(p.pages)) pages[k] = increment(n)
      data.hours = hours
      data.pages = pages
      p.sessions = 0
      p.minutes = 0
      p.hours = {}
      p.pages = {}
      // Offline-cached: queued and sent when back online. Failures are not worth bothering the user.
      setDoc(doc(db, 'activity', `${uid}_${date}`), data, { merge: true }).catch(() => {})
    }
    const touch = () => {
      const now = Date.now()
      if (now - lastSeen.current > SESSION_GAP_MS) {
        p.sessions++
        const h = String(new Date().getHours())
        p.hours[h] = (p.hours[h] ?? 0) + 1
      }
      lastSeen.current = now
      lastInteraction.current = now
    }
    touch()
    flush()

    const onInteract = () => touch()
    const onVisibility = () => (document.visibilityState === 'visible' ? touch() : flush())
    const beat = window.setInterval(() => {
      // Only count minutes when the page is visible and someone used it in the last 2 minutes.
      if (document.visibilityState === 'visible' && Date.now() - lastInteraction.current < 2 * BEAT_MS) {
        p.minutes++
        lastSeen.current = Date.now()
      }
    }, BEAT_MS)
    const flusher = window.setInterval(flush, FLUSH_MS)
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, onInteract, { passive: true }))
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      flush()
      window.clearInterval(beat)
      window.clearInterval(flusher)
      events.forEach((e) => window.removeEventListener(e, onInteract))
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [uid, mode])

  useEffect(() => {
    const k = pageKey(pathname)
    pending.current.pages[k] = (pending.current.pages[k] ?? 0) + 1
  }, [pathname])
}

/** Renders nothing; mounts the tracker inside the router. */
export function ActivityTracker({ uid, mode }: { uid: string; mode: Mode }) {
  useActivityTracker(uid, mode)
  return null
}

export async function getMyActivity(uid: string): Promise<ActivityDay[]> {
  const snap = await getDocs(query(collection(db, 'activity'), where('uid', '==', uid)))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<ActivityDay, 'id'>), id: d.id }))
}

export async function deleteMyActivity(uid: string) {
  const snap = await getDocs(query(collection(db, 'activity'), where('uid', '==', uid)))
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)))
}
