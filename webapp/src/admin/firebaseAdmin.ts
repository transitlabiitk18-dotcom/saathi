import { initializeApp } from 'firebase/app'
import { browserSessionPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth'
import { addDoc, collection, connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { firebaseOptions, useEmulator } from '../lib/firebase'

/**
 * The admin panel runs on its own Firebase app instance, so its login is separate from the family /
 * researcher login in the same browser:
 * - session-only persistence: closing the tab signs the admin out;
 * - in-memory Firestore cache: no copy of patient data is kept on the admin's disk.
 * What an admin may read is decided by firestore.rules (admins/{uid}), not by this code.
 */
const adminApp = initializeApp(firebaseOptions, 'admin')

export const adminAuth = initializeAuth(adminApp, { persistence: browserSessionPersistence })
export const adminDb = initializeFirestore(adminApp, {})

if (useEmulator) {
  connectAuthEmulator(adminAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(adminDb, '127.0.0.1', 8080)
}

export type AuditAction = 'sign-in' | 'sign-out' | 'view-user' | 'view-patient' | 'export'

/** Appends to the admin audit log (rules make it append-only). */
export function audit(action: AuditAction, target = '') {
  const u = adminAuth.currentUser
  if (!u) return
  addDoc(collection(adminDb, 'adminLog'), { uid: u.uid, email: u.email ?? '', action, target, at: Date.now() }).catch(() => {})
}
