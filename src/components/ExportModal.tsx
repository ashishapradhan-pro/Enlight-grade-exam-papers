import { FileSpreadsheet, FileText, Globe, Printer, X } from 'lucide-react';
import type { ClassSummaryStats, GradingSession } from '../types';
import {
  downloadCsvReport,
  downloadHtmlReport,
  downloadMarkdownReport,
  downloadPdfReport,
} from '../utils/exporters';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: GradingSession;
  stats: ClassSummaryStats;
  onPrintView: () => void;
}

export function ExportModal({
  isOpen,
  onClose,
  session,
  stats,
  onPrintView,
}: ExportModalProps) {
  if (!isOpen) return null;

  const actions = [
    {
      title: 'Complete PDF Report',
      description:
        'Executive summary, ranked leaderboard, question analysis, and every student evaluation with corrections.',
      icon: FileText,
      actionLabel: 'Download .pdf',
      onClick: () => {
        downloadPdfReport(session, stats);
        onClose();
      },
    },
    {
      title: 'Standalone HTML Documentation',
      description:
        'A polished, self-contained web document with anchored leaderboard links and print-ready formatting.',
      icon: Globe,
      actionLabel: 'Download .html',
      onClick: () => {
        downloadHtmlReport(session, stats);
        onClose();
      },
    },
    {
      title: 'Markdown Documentation',
      description:
        'Structured tables, feedback, and corrections formatted cleanly for Notion, Docs, or GitHub.',
      icon: FileText,
      actionLabel: 'Download .md',
      onClick: () => {
        downloadMarkdownReport(session, stats);
        onClose();
      },
    },
    {
      title: 'Gradebook Spreadsheet',
      description:
        'Leaderboard rankings, totals, percentages, and per-question scores ready for Excel or Sheets.',
      icon: FileSpreadsheet,
      actionLabel: 'Download .csv',
      onClick: () => {
        downloadCsvReport(session, stats);
        onClose();
      },
    },
  ];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-lg border border-[#E4E2DC] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E2DC] pb-4">
          <div>
            <h2 id="export-modal-title" className="font-display text-[22px] font-semibold text-[#18181B]">
              Export Assessment Documentation
            </h2>
            <p className="mt-1 text-xs text-[#71717A] tabular-nums">
              {session.examTitle} · {stats.studentCount}{' '}
              {stats.studentCount === 1 ? 'student' : 'students'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export menu"
            className="cursor-pointer rounded p-1 text-[#71717A] hover:bg-[#F2F1EC] hover:text-[#18181B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2 divide-y divide-[#E4E2DC]">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-center justify-between gap-4 py-4">
                <div className="flex min-w-0 items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" strokeWidth={1.6} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#18181B]">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#71717A]">
                      {item.description}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="cursor-pointer rounded-md border border-[#1E3A8A] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-[#1E3A8A] hover:text-white whitespace-nowrap shrink-0"
                >
                  {item.actionLabel}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#E4E2DC] pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPrintView();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#18181B]"
          >
            <Printer className="h-4 w-4" />
            <span>Open browser print dialog</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F2F1EC]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
