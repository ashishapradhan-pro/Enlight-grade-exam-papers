import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { ClassSummaryStats } from '../types';
import { formatPercent, formatScore, getGradeFromPercentage } from '../utils/grading';

interface LeaderboardPanelProps {
  examTitle: string;
  stats: ClassSummaryStats;
  onSelectStudent: (submissionId: string) => void;
  standalone?: boolean;
}

type SortKey = 'rank' | 'name' | 'score' | 'correct';

export function LeaderboardPanel({
  examTitle,
  stats,
  onSelectStudent,
  standalone = false,
}: LeaderboardPanelProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rank');

  const rows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = normalized
      ? stats.ranked.filter((entry) => {
          const gradeBand = getGradeFromPercentage(entry.report.percentage);
          return (
            entry.report.studentName.toLowerCase().includes(normalized) ||
            gradeBand.grade.toLowerCase() === normalized ||
            `grade ${gradeBand.grade}`.toLowerCase().includes(normalized) ||
            gradeBand.division.toLowerCase().includes(normalized)
          );
        })
      : stats.ranked;

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortKey === 'name') return a.report.studentName.localeCompare(b.report.studentName);
      if (sortKey === 'score') return b.report.totalAwarded - a.report.totalAwarded;
      if (sortKey === 'correct') return b.correctCount - a.correctCount;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.report.studentName.localeCompare(b.report.studentName);
    });
    return sorted;
  }, [query, sortKey, stats.ranked]);

  const wrapperClass = standalone
    ? 'mx-auto max-w-[1160px] px-6 py-10 lg:px-10 lg:py-14'
    : '';

  return (
    <div className={wrapperClass}>
      {standalone && (
        <header className="mb-8 border-b border-[#CFCCC3] pb-6">
          <p className="text-xs font-medium text-[#71717A]">
            Class Rankings · {examTitle}
          </p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-tight text-[#18181B]">
            Class Leaderboard
          </h1>
          <div className="mt-6 grid grid-cols-2 gap-6 border-t border-[#E4E2DC] pt-5 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#71717A]">Students Ranked</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                {stats.studentCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#71717A]">Class Average</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                {formatPercent(stats.averagePct)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#71717A]">Highest Score</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#1E3A8A] tabular-nums">
                {formatScore(stats.highestScore)} / {formatScore(stats.totalPossible)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#71717A]">Pass Rate (≥ 35%)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                {formatPercent(stats.passRatePct)}
              </p>
            </div>
          </div>
        </header>
      )}

      {/* Search & Sort Controls */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by student, grade, or class..."
            className="w-full rounded-md border border-[#E4E2DC] bg-white py-2 pr-3 pl-9 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md bg-[#F2F1EC] p-1 text-xs">
          {(
            [
              { id: 'rank', label: 'Rank' },
              { id: 'score', label: 'Score' },
              { id: 'correct', label: 'Most Correct' },
              { id: 'name', label: 'Name' },
            ] as { id: SortKey; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortKey(opt.id)}
              className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                sortKey === opt.id
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Editorial Table */}
      <div className="overflow-x-auto rounded-lg border border-[#E4E2DC] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E4E2DC] bg-[#F8F8F6] text-xs font-medium text-[#71717A]">
              <th className="py-3 pr-3 pl-4 text-center w-16">Rank</th>
              <th className="px-3 py-3">Student</th>
              <th className="px-3 py-3 text-right">Score</th>
              <th className="px-3 py-3 w-44">Percentage</th>
              <th className="px-3 py-3">Grade</th>
              <th className="hidden sm:table-cell px-3 py-3 text-right">Correct</th>
              <th className="hidden sm:table-cell px-3 py-3 text-right">Partial</th>
              <th className="hidden sm:table-cell px-3 py-3 text-right">Missed</th>
              <th className="no-print py-3 pr-4 pl-2 text-right w-24">Sheet</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DC]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-[#71717A]">
                  No students match “{query}”.
                </td>
              </tr>
            ) : (
              rows.map((entry) => {
                const { report } = entry;
                const missed = entry.incorrectCount + entry.unansweredCount;
                const gradeBand = getGradeFromPercentage(report.percentage);
                return (
                  <tr
                    key={report.submissionId}
                    onClick={() => onSelectStudent(report.submissionId)}
                    className="cursor-pointer transition-colors hover:bg-[#F8F8F6]"
                  >
                    <td className="py-3.5 pr-3 pl-4 text-center font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                      {entry.isTied ? `=${entry.rank}` : entry.rank}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-medium text-[#18181B]">{report.studentName}</div>
                      {report.strengths[0] && (
                        <div className="mt-0.5 line-clamp-1 max-w-xs text-xs text-[#71717A]">
                          {report.strengths[0]}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-sm text-[#18181B] tabular-nums whitespace-nowrap">
                      {formatScore(report.totalAwarded)}{' '}
                      <span className="text-[#71717A]">/ {formatScore(report.totalPossible)}</span>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ECEAE4]">
                          <div
                            className={`h-full rounded-full ${gradeBand.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(0, report.percentage))}%` }}
                          />
                        </div>
                        <span className="font-mono w-12 text-right text-xs font-medium text-[#18181B] tabular-nums">
                          {formatPercent(report.percentage)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className={`font-mono text-xs font-semibold ${gradeBand.textClass}`}>
                        Grade {gradeBand.grade}
                      </div>
                      <div className="text-[11px] text-[#71717A]">{gradeBand.division}</div>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3.5 text-right font-mono text-xs text-[#166534] tabular-nums">
                      {entry.correctCount}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3.5 text-right font-mono text-xs text-[#92400E] tabular-nums">
                      {entry.partialCount}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3.5 text-right font-mono text-xs text-[#991B1B] tabular-nums">
                      {missed}
                    </td>
                    <td className="no-print py-3.5 pr-4 pl-2 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A]">
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
