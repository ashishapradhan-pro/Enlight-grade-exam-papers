import type { GradingSession } from '../types';

const STORAGE_KEY = 'markbook_sessions_v1';
const MAX_SAVED_SESSIONS = 20;

export function loadSavedSessions(): GradingSession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSessions(sessions: GradingSession[]): void {
  try {
    const trimmed = sessions.slice(0, MAX_SAVED_SESSIONS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Gracefully skip if localStorage quota is full
  }
}
