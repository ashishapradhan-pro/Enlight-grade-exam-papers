import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  GradingOptions,
  GradingStrictness,
  StudentSubmission,
  UploadedPaperFile,
} from '../types';
import { ACCEPTED_FILE_EXTENSIONS } from '../utils/files';
import { formatBytes } from '../utils/grading';

interface UploadWorkspaceProps {
  questionFiles: UploadedPaperFile[];
  submissions: StudentSubmission[];
  options: GradingOptions;
  isGrading: boolean;
  gradingPhase: string;
  gradingCompletedCount: number;
  gradingTotalCount: number;
  uploadError: string | null;
  onDismissError: () => void;
  onAddQuestionFiles: (files: FileList | File[]) => void;
  onRemoveQuestionFile: (fileId: string) => void;
  onAddAnswerFiles: (files: FileList | File[], groupAsOne: boolean) => void;
  onAddFilesToSubmission: (submissionId: string, files: FileList | File[]) => void;
  onRenameSubmission: (submissionId: string, name: string) => void;
  onRemoveSubmission: (submissionId: string) => void;
  onRemoveFileFromSubmission: (submissionId: string, fileId: string) => void;
  onOptionsChange: (next: GradingOptions) => void;
  onStartGrading: () => void;
  onRetrySubmission: (submissionId: string) => void;
  onLoadSample: () => void;
  onClearAll: () => void;
  hasActiveSession: boolean;
  onOpenReport: () => void;
}

export function UploadWorkspace({
  questionFiles,
  submissions,
  options,
  isGrading,
  gradingPhase,
  gradingCompletedCount,
  gradingTotalCount,
  uploadError,
  onDismissError,
  onAddQuestionFiles,
  onRemoveQuestionFile,
  onAddAnswerFiles,
  onAddFilesToSubmission,
  onRenameSubmission,
  onRemoveSubmission,
  onRemoveFileFromSubmission,
  onOptionsChange,
  onStartGrading,
  onRetrySubmission,
  onLoadSample,
  onClearAll,
  hasActiveSession,
  onOpenReport,
}: UploadWorkspaceProps) {
  const questionInputRef = useRef<HTMLInputElement>(null);
  const answerInputRef = useRef<HTMLInputElement>(null);
  const perStudentInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [dragTarget, setDragTarget] = useState<'question' | 'answer' | null>(null);
  const [groupAsOne, setGroupAsOne] = useState(false);

  const canGrade = questionFiles.length > 0 && submissions.length > 0 && !isGrading;
  const totalAnswerFiles = submissions.reduce((sum, s) => sum + s.files.length, 0);

  const handleDrop = (e: React.DragEvent, target: 'question' | 'answer') => {
    e.preventDefault();
    setDragTarget(null);
    if (isGrading || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    if (target === 'question') {
      onAddQuestionFiles(e.dataTransfer.files);
    } else {
      onAddAnswerFiles(e.dataTransfer.files, groupAsOne);
    }
  };

  const strictnessOptions: { id: GradingStrictness; label: string; hint: string }[] = [
    {
      id: 'encouraging',
      label: 'Encouraging',
      hint: 'Generous partial credit for clear understanding and valid method.',
    },
    {
      id: 'standard',
      label: 'Standard',
      hint: 'Balanced classroom grading with clear deductions for gaps or errors.',
    },
    {
      id: 'strict',
      label: 'Strict',
      hint: 'Exam-board precision requiring complete steps, terms, and units.',
    },
  ];

  const activeStrictness = strictnessOptions.find((o) => o.id === options.strictness);

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10 lg:px-10 lg:py-14">
      {/* Editorial Intro */}
      <section className="mb-10 max-w-3xl">
        <p className="mb-3 text-xs font-medium tracking-wide text-[#71717A]">
          Assessment Workspace · Multi-Student Grading &amp; Documentation
        </p>
        <h1 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] font-semibold leading-[1.12] tracking-tight text-[#18181B]">
          Grade exam papers like a teacher, publish like documentation.
        </h1>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-[#52525B]">
          Upload one question paper and any number of student answer sheets. Every submission is
          scored against a unified question rubric with line-by-line corrections, model answers, a
          ranked leaderboard, and downloadable PDF, HTML, Markdown, and CSV reports.
        </p>
      </section>

      {/* Error banner */}
      {uploadError && (
        <div
          role="alert"
          className="mb-8 flex items-start justify-between gap-4 rounded-md border border-[#ECC5C5] bg-[#FDF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss message"
            className="cursor-pointer rounded p-0.5 text-[#991B1B] hover:bg-[#991B1B]/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Two Upload Columns */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {/* Upload Card 1: Question Paper */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            if (!isGrading) setDragTarget('question');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => handleDrop(e, 'question')}
          className={`flex flex-col rounded-lg border bg-white p-6 transition-colors lg:p-7 ${
            dragTarget === 'question'
              ? 'border-[#1E3A8A] bg-[#EEF2FA]/50'
              : 'border-[#E4E2DC]'
          }`}
        >
          <div className="flex items-baseline justify-between gap-4 border-b border-[#E4E2DC] pb-4">
            <div>
              <h2 className="font-display text-[22px] font-semibold text-[#18181B]">
                01. Question Paper
              </h2>
              <p className="mt-1 text-xs text-[#71717A]">
                {questionFiles.length === 0
                  ? 'PDF, images (PNG/JPG/WebP), or TXT/MD'
                  : `${questionFiles.length} ${questionFiles.length === 1 ? 'file' : 'files'} attached`}
              </p>
            </div>
            <input
              ref={questionInputRef}
              type="file"
              accept={ACCEPTED_FILE_EXTENSIONS}
              multiple
              disabled={isGrading}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddQuestionFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isGrading}
              onClick={() => questionInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172E6E] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Upload Question Paper</span>
            </button>
          </div>

          <div className="mt-5 flex-1">
            {questionFiles.length === 0 ? (
              <button
                type="button"
                disabled={isGrading}
                onClick={() => questionInputRef.current?.click()}
                className="flex h-full min-h-[210px] w-full cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#CFCCC3] bg-[#F8F8F6] px-6 py-10 text-center transition-colors hover:border-[#1E3A8A] hover:bg-[#EEF2FA]/40"
              >
                <FileText className="mb-3 h-7 w-7 text-[#71717A]" strokeWidth={1.5} />
                <span className="text-sm font-medium text-[#18181B]">
                  Drop the question paper here or click to browse
                </span>
                <span className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#71717A]">
                  You can attach multiple pages of the same exam. We will extract questions and
                  marks into one unified rubric.
                </span>
              </button>
            ) : (
              <ul className="divide-y divide-[#E4E2DC]">
                {questionFiles.map((file, idx) => (
                  <li key={file.id} className="flex items-center justify-between gap-4 py-3 first:pt-0">
                    <div className="flex min-w-0 items-center gap-3">
                      {file.previewUrl ? (
                        <img
                          src={file.previewUrl}
                          alt={file.name}
                          referrerPolicy="no-referrer"
                          className="h-11 w-9 shrink-0 rounded border border-[#E4E2DC] object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-9 shrink-0 items-center justify-center rounded border border-[#E4E2DC] bg-[#F2F1EC] text-[#52525B]">
                          {file.mimeType.startsWith('image/') ? (
                            <ImageIcon className="h-4 w-4" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#18181B]">{file.name}</p>
                        <p className="text-xs text-[#71717A] tabular-nums">
                          Page {idx + 1} · {formatBytes(file.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isGrading}
                      onClick={() => onRemoveQuestionFile(file.id)}
                      aria-label={`Remove ${file.name}`}
                      className="cursor-pointer rounded p-1.5 text-[#71717A] transition-colors hover:bg-[#F2F1EC] hover:text-[#991B1B] disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
                <li className="pt-3">
                  <button
                    type="button"
                    disabled={isGrading}
                    onClick={() => questionInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#1E3A8A] hover:underline disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add another page</span>
                  </button>
                </li>
              </ul>
            )}
          </div>
        </section>

        {/* Upload Card 2: Multiple Answer Papers */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            if (!isGrading) setDragTarget('answer');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => handleDrop(e, 'answer')}
          className={`flex flex-col rounded-lg border bg-white p-6 transition-colors lg:p-7 ${
            dragTarget === 'answer'
              ? 'border-[#1E3A8A] bg-[#EEF2FA]/50'
              : 'border-[#E4E2DC]'
          }`}
        >
          <div className="flex items-baseline justify-between gap-4 border-b border-[#E4E2DC] pb-4">
            <div>
              <h2 className="font-display text-[22px] font-semibold text-[#18181B]">
                02. Answer Papers
              </h2>
              <p className="mt-1 text-xs text-[#71717A] tabular-nums">
                {submissions.length === 0
                  ? 'Select multiple student files at once'
                  : `${submissions.length} ${submissions.length === 1 ? 'student' : 'students'} · ${totalAnswerFiles} ${totalAnswerFiles === 1 ? 'file' : 'files'}`}
              </p>
            </div>
            <input
              ref={answerInputRef}
              type="file"
              accept={ACCEPTED_FILE_EXTENSIONS}
              multiple
              disabled={isGrading}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddAnswerFiles(e.target.files, groupAsOne);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isGrading}
              onClick={() => answerInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#1E3A8A] bg-white px-4 py-2 text-sm font-medium text-[#1E3A8A] transition-colors hover:bg-[#EEF2FA] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Upload Answer Papers</span>
            </button>
          </div>

          {/* Grouping toggle */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
            <span>When uploading multiple files together:</span>
            <div className="flex items-center gap-1 rounded-md bg-[#F2F1EC] p-0.5">
              <button
                type="button"
                disabled={isGrading}
                onClick={() => setGroupAsOne(false)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  !groupAsOne
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                One per student
              </button>
              <button
                type="button"
                disabled={isGrading}
                onClick={() => setGroupAsOne(true)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  groupAsOne
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Merge into one
              </button>
            </div>
          </div>

          <div className="mt-4 flex-1">
            {submissions.length === 0 ? (
              <button
                type="button"
                disabled={isGrading}
                onClick={() => answerInputRef.current?.click()}
                className="flex h-full min-h-[180px] w-full cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#CFCCC3] bg-[#F8F8F6] px-6 py-10 text-center transition-colors hover:border-[#1E3A8A] hover:bg-[#EEF2FA]/40"
              >
                <Upload className="mb-3 h-7 w-7 text-[#71717A]" strokeWidth={1.5} />
                <span className="text-sm font-medium text-[#18181B]">
                  Drop student answer papers here or click to browse
                </span>
                <span className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#71717A]">
                  Upload PDFs, handwritten photos, or text files for as many students as you need to
                  compare on the leaderboard.
                </span>
              </button>
            ) : (
              <div className="max-h-[340px] divide-y divide-[#E4E2DC] overflow-y-auto pr-1">
                {submissions.map((sub, idx) => (
                  <div key={sub.id} className="py-3 first:pt-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="font-mono w-6 shrink-0 text-xs text-[#71717A] tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={sub.studentName}
                          disabled={isGrading}
                          aria-label={`Student name for submission ${idx + 1}`}
                          onChange={(e) => onRenameSubmission(sub.id, e.target.value)}
                          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-[#18181B] transition-colors hover:border-[#E4E2DC] focus:border-[#1E3A8A] focus:bg-white focus:outline-none disabled:opacity-70"
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {sub.status === 'grading' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Grading</span>
                          </span>
                        )}
                        {sub.status === 'done' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534]">
                            <Check className="h-3.5 w-3.5" />
                            <span>Graded</span>
                          </span>
                        )}
                        {sub.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => onRetrySubmission(sub.id)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#991B1B] hover:underline"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry</span>
                          </button>
                        )}

                        <input
                          ref={(el) => {
                            perStudentInputRefs.current[sub.id] = el;
                          }}
                          type="file"
                          accept={ACCEPTED_FILE_EXTENSIONS}
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              onAddFilesToSubmission(sub.id, e.target.files);
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          disabled={isGrading}
                          title="Add another page for this student"
                          onClick={() => perStudentInputRefs.current[sub.id]?.click()}
                          className="cursor-pointer rounded p-1 text-[#71717A] transition-colors hover:bg-[#F2F1EC] hover:text-[#1E3A8A] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isGrading}
                          aria-label={`Remove ${sub.studentName}`}
                          onClick={() => onRemoveSubmission(sub.id)}
                          className="cursor-pointer rounded p-1 text-[#71717A] transition-colors hover:bg-[#F2F1EC] hover:text-[#991B1B] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Files belonging to this student */}
                    <div className="mt-1.5 ml-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#71717A]">
                      {sub.files.map((f) => (
                        <span key={f.id} className="inline-flex max-w-[240px] items-center gap-1">
                          <span className="truncate">{f.name}</span>
                          <span className="tabular-nums shrink-0">({formatBytes(f.size)})</span>
                          {sub.files.length > 1 && !isGrading && (
                            <button
                              type="button"
                              aria-label={`Remove file ${f.name}`}
                              onClick={() => onRemoveFileFromSubmission(sub.id, f.id)}
                              className="cursor-pointer text-[#A1A1AA] hover:text-[#991B1B]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>

                    {sub.error && (
                      <p className="mt-1.5 ml-8 text-xs text-[#991B1B]">{sub.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Grading Preferences — clean horizontal editorial strip */}
      <section className="mt-8 border-t border-b border-[#E4E2DC] py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#52525B]">Grading Standard</label>
            <div className="mt-2 inline-flex rounded-md bg-[#F2F1EC] p-1">
              {strictnessOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isGrading}
                  onClick={() => onOptionsChange({ ...options, strictness: opt.id })}
                  className={`cursor-pointer rounded px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    options.strictness === opt.id
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {activeStrictness && (
              <p className="mt-2 text-xs text-[#71717A]">{activeStrictness.hint}</p>
            )}
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="exam-title-input"
              className="block text-xs font-medium text-[#52525B]"
            >
              Exam Title (optional)
            </label>
            <input
              id="exam-title-input"
              type="text"
              disabled={isGrading}
              value={options.customExamTitle || ''}
              onChange={(e) => onOptionsChange({ ...options, customExamTitle: e.target.value })}
              placeholder="Auto-detected from paper"
              className="mt-2 w-full rounded-md border border-[#E4E2DC] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="teacher-notes-input"
              className="block text-xs font-medium text-[#52525B]"
            >
              Teacher Rubric Notes (optional)
            </label>
            <input
              id="teacher-notes-input"
              type="text"
              disabled={isGrading}
              value={options.teacherNotes}
              onChange={(e) => onOptionsChange({ ...options, teacherNotes: e.target.value })}
              placeholder="e.g., Deduct 0.5 for missing units"
              className="mt-2 w-full rounded-md border border-[#E4E2DC] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>
      </section>

      {/* Progress Indicator during active grading */}
      {isGrading && (
        <section className="mt-6 rounded-lg border border-[#DCE3F0] bg-[#F4F6FA] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-[#1E3A8A]" />
              <span className="text-sm font-medium text-[#18181B]">{gradingPhase}</span>
            </div>
            <span className="font-mono text-xs text-[#52525B] tabular-nums">
              {gradingCompletedCount} / {gradingTotalCount} completed
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE3F0]">
            <div
              className="h-full bg-[#1E3A8A] transition-all duration-300"
              style={{
                width: `${
                  gradingTotalCount > 0
                    ? Math.max(8, Math.round((gradingCompletedCount / gradingTotalCount) * 100))
                    : 15
                }%`,
              }}
            />
          </div>
        </section>
      )}

      {/* Primary Action Bar */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            disabled={!canGrade}
            onClick={onStartGrading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] disabled:cursor-not-allowed disabled:bg-[#CFCCC3] disabled:text-[#52525B] whitespace-nowrap"
          >
            {isGrading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Grading in progress...</span>
              </>
            ) : (
              <>
                <span>
                  {submissions.length > 0
                    ? `Grade ${submissions.length} ${submissions.length === 1 ? 'Paper' : 'Papers'}`
                    : 'Grade Papers'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          {!isGrading && questionFiles.length === 0 && submissions.length === 0 && (
            <button
              type="button"
              onClick={onLoadSample}
              className="cursor-pointer text-sm font-medium text-[#1E3A8A] underline decoration-[#1E3A8A]/40 underline-offset-4 hover:decoration-[#1E3A8A]"
            >
              Load sample Physics exam (1 question paper + 4 students)
            </button>
          )}

          {!isGrading && (questionFiles.length > 0 || submissions.length > 0) && (
            <button
              type="button"
              onClick={onClearAll}
              className="cursor-pointer text-sm text-[#71717A] hover:text-[#18181B]"
            >
              Clear uploads
            </button>
          )}
        </div>

        {hasActiveSession && !isGrading && (
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#1E3A8A] hover:underline"
          >
            <span>Open latest report</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Quiet What You Receive overview */}
      <section className="mt-16 border-t border-[#E4E2DC] pt-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <p className="font-mono text-xs text-[#71717A]">01</p>
            <h3 className="mt-1.5 text-[15px] font-semibold text-[#18181B]">
              Unified Rubric Scoring
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
              Every student is graded against the exact same extracted questions and mark scheme,
              so partial credit stays consistent across the whole class.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#71717A]">02</p>
            <h3 className="mt-1.5 text-[15px] font-semibold text-[#18181B]">
              Corrections &amp; Teacher Edits
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
              Each answer includes a transcription, feedback, explicit corrections, and a model
              answer. Adjust any score inline and rankings update immediately.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#71717A]">03</p>
            <h3 className="mt-1.5 text-[15px] font-semibold text-[#18181B]">
              Leaderboard &amp; Exports
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
              Download the complete report or individual student sheets as PDF, standalone HTML
              documentation, Markdown, or a spreadsheet-ready CSV gradebook.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
