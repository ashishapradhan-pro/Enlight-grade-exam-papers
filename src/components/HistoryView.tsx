import { ArrowRight, Trash2 } from 'lucide-react';
import type { GradingSession } from '../types';
import {
  computeClassSummary,
  formatDateReadable,
  formatPercent,
  formatScore,
} from '../utils/grading';

interface HistoryViewProps {
  sessions: GradingSession[];
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onStartNew: () => void;
}

export function HistoryView({
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onStartNew,
}: HistoryViewProps) {
  return (
    <div className="mx-auto max-w-[1040px] px-6 py-10 lg:px-10 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#CFCCC3] pb-6">
        <div>
          <p className="text-xs font-medium text-[#71717A]">Saved Archive · Local Browser Storage</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-tight text-[#18181B]">
            Past Assessments
          </h1>
        </div>
        <button
          type="button"
          onClick={onStartNew}
          className="cursor-pointer rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172E6E] whitespace-nowrap"
        >
          Grade New Exam
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-base font-medium text-[#18181B]">No saved grading reports yet.</p>
          <p className="mt-2 text-sm text-[#71717A]">
            Completed exam evaluations are saved automatically in your browser so you can review or
            download them anytime.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#CFCCC3] bg-white px-4 py-2 text-sm font-medium text-[#18181B] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
          >
            <span>Go to Workspace</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[#E4E2DC]">
          {sessions.map((session) => {
            const stats = computeClassSummary(session.rubric, session.results);
            const isActive = session.id === activeSessionId;
            return (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-4 py-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectSession(session.id)}
                      className="cursor-pointer font-display text-[20px] font-semibold text-[#18181B] hover:text-[#1E3A8A] text-left"
                    >
                      {session.examTitle}
                    </button>
                    {isActive && (
                      <span className="text-xs font-medium text-[#1E3A8A]">Current</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#71717A] tabular-nums">
                    {session.subject} · {formatDateReadable(session.createdAt)} ·{' '}
                    {stats.studentCount} {stats.studentCount === 1 ? 'student' : 'students'} ·{' '}
                    {session.rubric.questions.length} questions · Avg{' '}
                    {formatPercent(stats.averagePct)} ({formatScore(stats.averageScore)}/
                    {formatScore(stats.totalPossible)})
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E4E2DC] bg-white px-3.5 py-1.5 text-sm font-medium text-[#18181B] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                  >
                    <span>Open Report</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${session.examTitle}`}
                    onClick={() => onDeleteSession(session.id)}
                    className="cursor-pointer rounded p-2 text-[#71717A] transition-colors hover:bg-[#FDF2F2] hover:text-[#991B1B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
