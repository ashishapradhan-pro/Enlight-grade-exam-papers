import { useState } from 'react';
import { Check, Download, Edit3, X } from 'lucide-react';
import type {
  ClassSummaryStats,
  GradedQuestionResult,
  GradedStudentReport,
  GradingSession,
  QuestionStatus,
} from '../types';
import {
  formatPercent,
  formatScore,
  getGradeFromPercentage,
  statusMeta,
} from '../utils/grading';
import { downloadHtmlReport, downloadPdfReport } from '../utils/exporters';

interface StudentEvaluationSheetProps {
  session: GradingSession;
  stats: ClassSummaryStats;
  report: GradedStudentReport;
  rank: number;
  isTied: boolean;
  onUpdateQuestionScore: (
    submissionId: string,
    questionId: string,
    newMarks: number,
    newFeedback: string,
  ) => void;
}

type StatusFilter = 'all' | QuestionStatus;

export function StudentEvaluationSheet({
  session,
  stats,
  report,
  rank,
  isTied,
  onUpdateQuestionScore,
}: StudentEvaluationSheetProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftMarks, setDraftMarks] = useState<string>('');
  const [draftFeedback, setDraftFeedback] = useState<string>('');

  const gradeBand = getGradeFromPercentage(report.percentage);

  const filteredQuestions =
    filter === 'all'
      ? report.questions
      : report.questions.filter((q) => q.status === filter);

  const counts = {
    all: report.questions.length,
    incorrect: report.questions.filter((q) => q.status === 'incorrect').length,
    partial: report.questions.filter((q) => q.status === 'partial').length,
    correct: report.questions.filter((q) => q.status === 'correct').length,
    unanswered: report.questions.filter((q) => q.status === 'unanswered').length,
  };

  const beginEdit = (q: GradedQuestionResult) => {
    setEditingId(q.questionId);
    setDraftMarks(String(q.awardedMarks));
    setDraftFeedback(q.teacherFeedback);
  };

  const saveEdit = (q: GradedQuestionResult) => {
    const parsed = Number(draftMarks);
    const clamped = Number.isFinite(parsed)
      ? Math.max(0, Math.min(q.maxMarks, Math.round(parsed * 2) / 2))
      : q.awardedMarks;
    onUpdateQuestionScore(report.submissionId, q.questionId, clamped, draftFeedback.trim());
    setEditingId(null);
  };

  return (
    <article className="print-break-before">
      {/* Student Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-[#CFCCC3] pb-6">
        <div>
          <p className="text-xs text-[#71717A] tabular-nums">
            Rank {isTied ? `=${rank}` : rank} of {stats.studentCount} ·{' '}
            {report.sourceFileNames.join(', ')}
          </p>
          <h2 className="mt-1 font-display text-[30px] font-semibold tracking-tight text-[#18181B]">
            {report.studentName}
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-6">
          <div className="text-right">
            <div className="font-mono text-[28px] font-semibold leading-none text-[#1E3A8A] tabular-nums">
              {formatScore(report.totalAwarded)}
              <span className="text-lg font-normal text-[#71717A]">
                {' '}
                / {formatScore(report.totalPossible)}
              </span>
            </div>
            <p className="mt-1.5 font-mono text-xs text-[#52525B] tabular-nums">
              {formatPercent(report.percentage)} ·{' '}
              <span className={`font-semibold ${gradeBand.textClass}`}>
                Grade {gradeBand.grade} ({gradeBand.division})
              </span>
            </p>
            {gradeBand.grade === 'E' && (
              <p className="mt-0.5 text-[11px] text-[#991B1B]">
                Needs re-exam or supplementary test
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Per-student download bar */}
      <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="text-[#71717A] tabular-nums">
          {counts.correct} correct · {counts.partial} partial · {counts.incorrect} incorrect
          {counts.unanswered > 0 ? ` · ${counts.unanswered} unanswered` : ''}
        </p>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => downloadPdfReport(session, stats, report)}
            className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#1E3A8A] hover:underline whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Student PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadHtmlReport(session, stats, report)}
            className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#52525B] hover:text-[#18181B] hover:underline whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>HTML</span>
          </button>
        </div>
      </div>

      {/* Overall teacher remark */}
      {report.summaryRemark && (
        <p className="mt-6 text-[15.5px] leading-relaxed text-[#27272A]">
          {report.summaryRemark}
        </p>
      )}

      {/* Strengths & Areas to Improve */}
      {(report.strengths.length > 0 || report.areasToImprove.length > 0) && (
        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-b border-[#E4E2DC] py-5 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-[#166534]">Strengths</h3>
            <ul className="mt-2.5 space-y-1.5 text-sm leading-relaxed text-[#27272A]">
              {report.strengths.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="mt-0.5 text-[#166534]" aria-hidden="true">
                    +
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#991B1B]">Areas to Improve</h3>
            <ul className="mt-2.5 space-y-1.5 text-sm leading-relaxed text-[#27272A]">
              {report.areasToImprove.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="mt-0.5 text-[#991B1B]" aria-hidden="true">
                    –
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="no-print mt-8 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-[20px] font-semibold text-[#18181B]">
          Question-by-Question Review
        </h3>
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F2F1EC] p-1 text-xs">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'incorrect', label: `Needs Correction (${counts.incorrect})` },
              { id: 'partial', label: `Partial (${counts.partial})` },
              { id: 'correct', label: `Correct (${counts.correct})` },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Question Cards */}
      <div className="mt-5 space-y-5">
        {filteredQuestions.length === 0 ? (
          <p className="rounded-lg border border-[#E4E2DC] bg-[#F8F8F6] px-5 py-8 text-center text-sm text-[#71717A]">
            No questions match this filter for {report.studentName}.
          </p>
        ) : (
          filteredQuestions.map((q) => {
            const meta = statusMeta(q.status);
            const isEditing = editingId === q.questionId;

            return (
              <section
                key={q.questionId}
                className="print-avoid-break rounded-lg border border-[#E4E2DC] bg-white p-5 lg:p-6"
              >
                {/* Question top row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-sm">
                    <span className="font-mono font-semibold text-[#18181B]">
                      {q.questionNumber}
                    </span>
                    <span className="text-[#CFCCC3]" aria-hidden="true">
                      ·
                    </span>
                    <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                    {q.teacherOverride && (
                      <>
                        <span className="text-[#CFCCC3]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#1E3A8A]">Adjusted by teacher</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-semibold text-[#18181B] tabular-nums">
                      {formatScore(q.awardedMarks)}{' '}
                      <span className="font-normal text-[#71717A]">/ {formatScore(q.maxMarks)}</span>
                    </span>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => beginEdit(q)}
                        className="no-print inline-flex cursor-pointer items-center gap-1 rounded border border-[#E4E2DC] px-2 py-1 text-xs font-medium text-[#52525B] transition-colors hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Question Prompt */}
                <p className="mt-3 text-[15px] font-medium leading-relaxed text-[#18181B]">
                  {q.questionPrompt}
                </p>

                {/* Inline Teacher Score Override */}
                {isEditing && (
                  <div className="no-print mt-4 rounded-md border border-[#DCE3F0] bg-[#F4F6FA] p-4">
                    <div className="flex flex-wrap items-end gap-4">
                      <div>
                        <label
                          htmlFor={`marks-${q.questionId}`}
                          className="block text-xs font-medium text-[#18181B]"
                        >
                          Awarded Marks (0 – {formatScore(q.maxMarks)})
                        </label>
                        <input
                          id={`marks-${q.questionId}`}
                          type="number"
                          step="0.5"
                          min="0"
                          max={q.maxMarks}
                          value={draftMarks}
                          onChange={(e) => setDraftMarks(e.target.value)}
                          className="mt-1.5 w-28 rounded-md border border-[#CFCCC3] bg-white px-3 py-1.5 font-mono text-sm text-[#18181B] focus:border-[#1E3A8A] focus:outline-none tabular-nums"
                        />
                      </div>
                      <div className="min-w-[240px] flex-1">
                        <label
                          htmlFor={`fb-${q.questionId}`}
                          className="block text-xs font-medium text-[#18181B]"
                        >
                          Teacher Feedback
                        </label>
                        <input
                          id={`fb-${q.questionId}`}
                          type="text"
                          value={draftFeedback}
                          onChange={(e) => setDraftFeedback(e.target.value)}
                          className="mt-1.5 w-full rounded-md border border-[#CFCCC3] bg-white px-3 py-1.5 text-sm text-[#18181B] focus:border-[#1E3A8A] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(q)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172E6E]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Save Adjustment</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#CFCCC3] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] hover:text-[#18181B]"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Structured documentation blocks */}
                <div className="mt-4 space-y-4 border-t border-[#F2F1EC] pt-4 text-sm leading-relaxed">
                  <div>
                    <p className="text-xs font-semibold text-[#71717A]">Student Response</p>
                    <p className="mt-1 whitespace-pre-wrap text-[#27272A]">
                      {q.studentAnswerTranscript || 'No answer was provided on the submitted paper.'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#71717A]">Teacher Feedback</p>
                    <p className="mt-1 text-[#27272A]">{q.teacherFeedback}</p>
                  </div>

                  {q.corrections.length > 0 && (
                    <div className="rounded-md border border-[#ECC5C5] bg-[#FDF2F2] px-4 py-3">
                      <p className="text-xs font-semibold text-[#991B1B]">Corrections</p>
                      <ul className="mt-1.5 space-y-1 text-sm text-[#451010]">
                        {q.corrections.map((c, idx) => (
                          <li key={idx} className="flex gap-2">
                            <span aria-hidden="true">•</span>
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {q.modelAnswer && (
                    <div className="rounded-md border border-[#DCE3F0] bg-[#F4F6FA] px-4 py-3">
                      <p className="text-xs font-semibold text-[#1E3A8A]">Model Answer</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[#1E293B]">
                        {q.modelAnswer}
                      </p>
                    </div>
                  )}

                  {(q.keyPointsHit.length > 0 || q.keyPointsMissed.length > 0) && (
                    <div className="grid grid-cols-1 gap-3 pt-1 text-xs md:grid-cols-2">
                      {q.keyPointsHit.length > 0 && (
                        <div>
                          <span className="font-semibold text-[#166534]">Rubric points met: </span>
                          <span className="text-[#52525B]">{q.keyPointsHit.join('; ')}</span>
                        </div>
                      )}
                      {q.keyPointsMissed.length > 0 && (
                        <div>
                          <span className="font-semibold text-[#991B1B]">
                            Rubric points missed:{' '}
                          </span>
                          <span className="text-[#52525B]">{q.keyPointsMissed.join('; ')}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>
    </article>
  );
}
