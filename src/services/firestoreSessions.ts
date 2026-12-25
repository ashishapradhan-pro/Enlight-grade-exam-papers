import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { GradingSession } from '../types';
import { computeClassSummary } from '../utils/grading';

function clampString(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const raw = (val ?? fallback).trim();
  return raw.length > maxLen ? raw.slice(0, maxLen) : raw;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function timestampToIso(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return fallbackIso;
}

/**
 * Ensures the user's private profile doc exists at /users/{uid}.
 * Only called when user.emailVerified is true to satisfy firestore.rules.
 */
export async function upsertUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) return;

  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const providerId = user.providerData.some((p) => p.providerId === 'google.com')
    ? 'google.com'
    : 'password';
  const displayName = clampString(user.displayName || user.email.split('@')[0], 120, 'Teacher');
  const email = clampString(user.email, 254);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        authProvider: providerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const current = existingSnap.data();
      if (
        current.displayName !== displayName ||
        current.email !== email ||
        current.authProvider !== providerId
      ) {
        await updateDoc(ref, {
          displayName,
          email,
          authProvider: providerId,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchUserSessions(uid: string): Promise<GradingSession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const nowIso = new Date().toISOString();
      return {
        id: docSnap.id,
        createdAt: timestampToIso(data.createdAt, nowIso),
        updatedAt: timestampToIso(data.updatedAt, nowIso),
        examTitle: String(data.examTitle || 'Graded Examination'),
        subject: String(data.subject || 'General Assessment'),
        strictness:
          data.strictness === 'encouraging' || data.strictness === 'strict'
            ? data.strictness
            : 'standard',
        teacherNotes: String(data.teacherNotes || ''),
        rubric: data.rubric,
        results: Array.isArray(data.results) ? data.results : [],
      } as GradingSession;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserSession(user: User, session: GradingSession): Promise<void> {
  if (!user.emailVerified) return;
  await upsertUserProfile(user);

  const safeId = session.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `users/${user.uid}/sessions/${safeId}`;
  const ref = doc(db, 'users', user.uid, 'sessions', safeId);

  const boundedResults = session.results.slice(0, 100);
  const stats = computeClassSummary(session.rubric, boundedResults);

  const payload = {
    ownerId: user.uid,
    examTitle: clampString(session.examTitle, 200, 'Graded Examination'),
    subject: clampString(session.subject, 120, 'General Assessment'),
    strictness: session.strictness,
    teacherNotes: clampString(session.teacherNotes, 2000),
    rubric: stripUndefined(session.rubric),
    results: stripUndefined(boundedResults),
    studentCount: boundedResults.length,
    averagePct: Math.max(0, Math.min(100, stats.averagePct)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserSession(user: User, session: GradingSession): Promise<void> {
  if (!user.emailVerified) return;

  const safeId = session.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `users/${user.uid}/sessions/${safeId}`;
  const ref = doc(db, 'users', user.uid, 'sessions', safeId);

  const boundedResults = session.results.slice(0, 100);
  const stats = computeClassSummary(session.rubric, boundedResults);

  try {
    await updateDoc(ref, {
      examTitle: clampString(session.examTitle, 200, 'Graded Examination'),
      subject: clampString(session.subject, 120, 'General Assessment'),
      strictness: session.strictness,
      teacherNotes: clampString(session.teacherNotes, 2000),
      rubric: stripUndefined(session.rubric),
      results: stripUndefined(boundedResults),
      studentCount: boundedResults.length,
      averagePct: Math.max(0, Math.min(100, stats.averagePct)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserSession(user: User, sessionId: string): Promise<void> {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `users/${user.uid}/sessions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'sessions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
