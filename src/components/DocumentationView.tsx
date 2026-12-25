import { ArrowLeft, Download, FileSpreadsheet, FileText, Globe } from 'lucide-react';
import type { ClassSummaryStats, GradingSession } from '../types';
import {
  formatDateReadable,
  formatPercent,
  formatScore,
  getGradeFromPercentage,
  GRADE_SCALE,
} from '../utils/grading';
import {
  downloadCsvReport,
  downloadHtmlReport,
  downloadMarkdownReport,
  downloadPdfReport,
} from '../utils/exporters';
import { LeaderboardPanel } from './LeaderboardPanel';
import { StudentEvaluationSheet } from './StudentEvaluationSheet';

export type DocSection =
  | { type: 'summary' }
  | { type: 'leaderboard' }
  | { type: 'analysis' }
  | { type: 'student'; submissionId: string };

interface DocumentationViewProps {
  session: GradingSession;
  stats: ClassSummaryStats;
  activeSection: DocSection;
  onSelectSection: (section: DocSection) => void;
  onUpdateQuestionScore: (
    submissionId: string,
    questionId: string,
    newMarks: number,
    newFeedback: string,
  ) => void;
  onBackToWorkspace: () => void;
}

export function DocumentationView({
  session,
  stats,
  activeSection,
  onSelectSection,
  onUpdateQuestionScore,
  onBackToWorkspace,
}: DocumentationViewProps) {
  const maxDistCount = Math.max(1, ...stats.distribution.map((d) => d.count));

  const selectedStudentEntry =
    activeSection.type === 'student'
      ? stats.ranked.find((e) => e.report.submissionId === activeSection.submissionId) ||
        stats.ranked[0]
      : undefined;

  const hardestQuestions = [...stats.questionMetrics]
    .sort((a, b) => a.averagePct - b.averagePct)
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 lg:px-10 lg:py-10">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
        {/* Sticky Documentation Outline Rail */}
        <aside className="no-print lg:sticky lg:top-24">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="mb-5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#71717A] hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to uploads</span>
          </button>

          <nav aria-label="Report sections" className="space-y-6">
            <div>
              <p className="mb-2 text-xs font-semibold text-[#71717A]">Documentation Contents</p>
              <ul className="space-y-1 text-sm">
                {[
                  { id: 'summary', label: '01. Executive Summary', sec: { type: 'summary' as const } },
                  { id: 'leaderboard', label: '02. Class Leaderboard', sec: { type: 'leaderboard' as const } },
                  { id: 'analysis', label: '03. Question Analysis', sec: { type: 'analysis' as const } },
                ].map((item) => {
                  const isActive = activeSection.type === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelectSection(item.sec)}
                        className={`w-full cursor-pointer rounded-md px-3 py-1.5 text-left transition-colors ${
                          isActive
                            ? 'bg-[#EEF2FA] font-semibold text-[#1E3A8A]'
                            : 'text-[#52525B] hover:bg-[#F2F1EC] hover:text-[#18181B]'
                        }`}
                      >
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#71717A]">
                04. Student Evaluations ({stats.studentCount})
              </p>
              <ul className="max-h-[300px] space-y-0.5 overflow-y-auto pr-1 text-sm">
                {stats.ranked.map((entry) => {
                  const isActive =
                    activeSection.type === 'student' &&
                    activeSection.submissionId === entry.report.submissionId;
                  return (
                    <li key={entry.report.submissionId}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectSection({
                            type: 'student',
                            submissionId: entry.report.submissionId,
                          })
                        }
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left transition-colors ${
                          isActive
                            ? 'bg-[#EEF2FA] font-semibold text-[#1E3A8A]'
                            : 'text-[#52525B] hover:bg-[#F2F1EC] hover:text-[#18181B]'
                        }`}
                      >
                        <span className="truncate">
                          <span className="mr-1.5 font-mono text-xs text-[#A1A1AA] tabular-nums">
                            {entry.isTied ? `=${entry.rank}` : entry.rank}.
                          </span>
                          {entry.report.studentName}
                        </span>
                        <span className="font-mono text-xs tabular-nums shrink-0">
                          {formatPercent(entry.report.percentage)}{' '}
                          <span className={`font-semibold ${getGradeFromPercentage(entry.report.percentage).textClass}`}>
                            {getGradeFromPercentage(entry.report.percentage).grade}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="border-t border-[#E4E2DC] pt-5">
              <p className="mb-2.5 text-xs font-semibold text-[#71717A]">Downloads</p>
              <div className="space-y-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => downloadPdfReport(session, stats)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 font-medium text-[#18181B] hover:bg-[#F2F1EC]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  <span>Full Report (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadHtmlReport(session, stats)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 font-medium text-[#18181B] hover:bg-[#F2F1EC]"
                >
                  <Globe className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  <span>Web Doc (HTML)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadMarkdownReport(session, stats)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 font-medium text-[#18181B] hover:bg-[#F2F1EC]"
                >
                  <Download className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  <span>Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsvReport(session, stats)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 font-medium text-[#18181B] hover:bg-[#F2F1EC]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  <span>Gradebook (CSV)</span>
                </button>
              </div>
            </div>
          </nav>
        </aside>

        {/* Main Reading Document Sheet */}
        <main className="print-full-width min-w-0 rounded-lg border border-[#E4E2DC] bg-white px-6 py-8 lg:px-12 lg:py-11">
          {/* Document Masthead */}
          <header className="flex items-center gap-4 border-b border-[#CFCCC3] pb-6">
            <img
              src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
              alt="Enlight logo"
              className="h-14 w-14 shrink-0 rounded-full object-contain"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#71717A] tabular-nums">
                {session.subject} · Evaluated {formatDateReadable(session.createdAt)} ·{' '}
                {session.strictness[0].toUpperCase() + session.strictness.slice(1)} Standard ·{' '}
                {session.rubric.questions.length} Questions · {formatScore(stats.totalPossible)}{' '}
                Marks
              </p>
              <h1 className="mt-1.5 font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-tight tracking-tight text-[#18181B]">
                {session.examTitle}
              </h1>
            </div>
          </header>

          {/* Active Section Content (on print, show everything cleanly) */}
          <div className="mt-8">
            {activeSection.type === 'summary' && (
              <div className="space-y-10">
                {/* Summary KPI Strip */}
                <section aria-label="Class summary metrics">
                  <h2 className="font-display text-[22px] font-semibold text-[#18181B]">
                    01. Executive Summary
                  </h2>
                  <div className="mt-5 grid grid-cols-2 gap-6 border-t border-b border-[#E4E2DC] py-5 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-[#71717A]">Students Graded</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                        {stats.studentCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#71717A]">Class Average</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                        {formatPercent(stats.averagePct)}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[#71717A] tabular-nums">
                        {formatScore(stats.averageScore)} / {formatScore(stats.totalPossible)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#71717A]">Highest Score</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-[#1E3A8A] tabular-nums">
                        {formatPercent(stats.highestPct)}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[#71717A] tabular-nums">
                        {stats.ranked[0]?.report.studentName}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#71717A]">Pass Rate (≥ 35%)</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                        {formatPercent(stats.passRatePct)}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[#71717A] tabular-nums">
                        Median {formatPercent(stats.medianPct)}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Grade Distribution Bar Chart */}
                <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B]">
                      Percentage-Based Grade Distribution
                    </h3>
                    <p className="mt-1 text-xs text-[#71717A]">
                      Grades are assigned strictly by percentage, not raw total marks
                    </p>
                    <div className="mt-5 space-y-3.5">
                      {stats.distribution.map((band) => {
                        const scale = GRADE_SCALE.find((g) => g.grade === band.grade);
                        const widthPct = (band.count / maxDistCount) * 100;
                        return (
                          <div key={band.grade} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="font-medium text-[#18181B]">
                                <span className={`font-mono font-semibold ${scale?.textClass ?? ''}`}>
                                  {band.label}
                                </span>{' '}
                                · {band.division}{' '}
                                <span className="font-normal text-[#71717A]">
                                  ({band.description})
                                </span>
                              </span>
                              <span className="font-mono text-[#71717A] tabular-nums shrink-0">
                                {band.range}
                              </span>
                            </div>
                            <div className="grid grid-cols-[1fr_32px] items-center gap-3 text-xs">
                              <div className="h-2 overflow-hidden rounded-full bg-[#F2F1EC]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${scale?.barClass ?? 'bg-[#1E3A8A]'}`}
                                  style={{ width: band.count > 0 ? `${Math.max(8, widthPct)}%` : '0%' }}
                                />
                              </div>
                              <span className="font-mono text-right text-[#52525B] tabular-nums">
                                {band.count}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B]">
                      Questions Needing Most Review
                    </h3>
                    <p className="mt-1 text-xs text-[#71717A]">
                      Lowest average accuracy across submitted papers
                    </p>
                    <div className="mt-5 divide-y divide-[#E4E2DC]">
                      {hardestQuestions.map((qm) => (
                        <div key={qm.questionId} className="py-3 first:pt-0">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="font-mono font-semibold text-[#18181B]">
                              {qm.questionNumber}
                            </span>
                            <span className="font-mono text-xs text-[#991B1B] tabular-nums">
                              {formatPercent(qm.averagePct)} avg ({formatScore(qm.averageScore)}/
                              {formatScore(qm.maxMarks)})
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                            {qm.prompt}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Preview Leaderboard inside Executive Summary */}
                <section>
                  <div className="mb-4 flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-[20px] font-semibold text-[#18181B]">
                      Class Leaderboard Snapshot
                    </h3>
                    <button
                      type="button"
                      onClick={() => onSelectSection({ type: 'leaderboard' })}
                      className="no-print cursor-pointer text-xs font-medium text-[#1E3A8A] hover:underline"
                    >
                      Open full leaderboard
                    </button>
                  </div>
                  <LeaderboardPanel
                    examTitle={session.examTitle}
                    stats={stats}
                    onSelectStudent={(submissionId) =>
                      onSelectSection({ type: 'student', submissionId })
                    }
                  />
                </section>
              </div>
            )}

            {activeSection.type === 'leaderboard' && (
              <div>
                <h2 className="mb-5 font-display text-[22px] font-semibold text-[#18181B]">
                  02. Class Leaderboard
                </h2>
                <LeaderboardPanel
                  examTitle={session.examTitle}
                  stats={stats}
                  onSelectStudent={(submissionId) =>
                    onSelectSection({ type: 'student', submissionId })
                  }
                />
              </div>
            )}

            {activeSection.type === 'analysis' && (
              <div className="space-y-8">
                <div>
                  <h2 className="font-display text-[22px] font-semibold text-[#18181B]">
                    03. Question-by-Question Analysis
                  </h2>
                  <p className="mt-1 text-sm text-[#52525B]">
                    Cross-student comparison matrix highlighting class accuracy and recurring
                    mistakes per question.
                  </p>
                </div>

                {/* Cross-student Score Matrix */}
                <div className="overflow-x-auto rounded-lg border border-[#E4E2DC]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E2DC] bg-[#F8F8F6] text-[#71717A]">
                        <th className="py-2.5 pr-3 pl-4 font-semibold">Student</th>
                        {session.rubric.questions.map((q) => (
                          <th key={q.id} className="px-2.5 py-2.5 text-center font-mono font-semibold">
                            <div>{q.number}</div>
                            <div className="font-normal text-[#A1A1AA]">
                              /{formatScore(q.maxMarks)}
                            </div>
                          </th>
                        ))}
                        <th className="py-2.5 pr-4 pl-3 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E2DC]">
                      {stats.ranked.map((entry) => (
                        <tr key={entry.report.submissionId} className="hover:bg-[#F8F8F6]">
                          <td className="py-2.5 pr-3 pl-4 font-medium text-[#18181B] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectSection({
                                  type: 'student',
                                  submissionId: entry.report.submissionId,
                                })
                              }
                              className="cursor-pointer hover:text-[#1E3A8A] hover:underline"
                            >
                              {entry.report.studentName}
                            </button>
                          </td>
                          {session.rubric.questions.map((rq) => {
                            const qr = entry.report.questions.find((q) => q.questionId === rq.id);
                            const score = qr ? qr.awardedMarks : 0;
                            const status = qr?.status || 'unanswered';
                            const cellTone =
                              status === 'correct'
                                ? 'bg-[#F0F9F3] text-[#166534]'
                                : status === 'partial'
                                  ? 'bg-[#FDF8EC] text-[#92400E]'
                                  : status === 'unanswered'
                                    ? 'bg-[#F4F4F5] text-[#71717A]'
                                    : 'bg-[#FDF2F2] text-[#991B1B]';
                            return (
                              <td
                                key={rq.id}
                                className={`px-2.5 py-2.5 text-center font-mono font-medium tabular-nums ${cellTone}`}
                              >
                                {formatScore(score)}
                              </td>
                            );
                          })}
                          <td className="py-2.5 pr-4 pl-3 text-right font-mono font-semibold text-[#18181B] tabular-nums whitespace-nowrap">
                            {formatScore(entry.report.totalAwarded)} /{' '}
                            {formatScore(entry.report.totalPossible)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Detailed Breakdown Per Question */}
                <div className="divide-y divide-[#E4E2DC]">
                  {stats.questionMetrics.map((qm) => {
                    const rubricQ = session.rubric.questions.find((q) => q.id === qm.questionId);
                    return (
                      <section key={qm.questionId} className="py-6 first:pt-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-3">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <span className="font-mono text-sm font-semibold text-[#18181B]">
                              {qm.questionNumber}
                            </span>
                            <span className="text-xs text-[#71717A] tabular-nums">
                              {formatScore(qm.maxMarks)} marks · {qm.fullCreditCount} full credit ·{' '}
                              {qm.partialCount} partial · {qm.incorrectCount + qm.unansweredCount}{' '}
                              missed
                            </span>
                          </div>
                          <span className="font-mono text-sm font-semibold text-[#1E3A8A] tabular-nums">
                            {formatScore(qm.averageScore)} / {formatScore(qm.maxMarks)} (
                            {formatPercent(qm.averagePct)})
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[#18181B]">{qm.prompt}</p>

                        {qm.commonMistakes.length > 0 && (
                          <div className="mt-3 rounded-md border border-[#ECC5C5] bg-[#FDF2F2] px-4 py-3">
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Common Corrections Noted
                            </p>
                            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#451010]">
                              {qm.commonMistakes.map((m, idx) => (
                                <li key={idx}>• {m}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {rubricQ?.modelAnswer && (
                          <div className="mt-3 rounded-md border border-[#DCE3F0] bg-[#F4F6FA] px-4 py-3">
                            <p className="text-xs font-semibold text-[#1E3A8A]">
                              Reference Answer
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[#1E293B]">
                              {rubricQ.modelAnswer}
                            </p>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              </div>
            )}

            {activeSection.type === 'student' && selectedStudentEntry && (
              <StudentEvaluationSheet
                session={session}
                stats={stats}
                report={selectedStudentEntry.report}
                rank={selectedStudentEntry.rank}
                isTied={selectedStudentEntry.isTied}
                onUpdateQuestionScore={onUpdateQuestionScore}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
