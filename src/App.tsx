import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { Loader2, Mail } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { DocumentationView, type DocSection } from './components/DocumentationView';
import { ExportModal } from './components/ExportModal';
import { HistoryView } from './components/HistoryView';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { TopBar, type AppView } from './components/TopBar';
import { UploadWorkspace } from './components/UploadWorkspace';
import { auth } from './firebase';
import {
  deleteUserSession,
  fetchUserSessions,
  saveUserSession,
  updateUserSession,
  upsertUserProfile,
} from './services/firestoreSessions';
import type {
  GradedStudentReport,
  GradingOptions,
  GradingSession,
  ParsedQuestionPaper,
  StudentSubmission,
  UploadedPaperFile,
} from './types';
import {
  processUploadedFile,
  revokeFilePreviews,
  stripFileForRequest,
} from './utils/files';
import {
  cleanStudentNameFromFilename,
  computeClassSummary,
  deriveStatusFromScore,
  recalculateStudentReport,
} from './utils/grading';
import { createSampleExamBundle } from './utils/samplePapers';
import { loadSavedSessions, persistSessions } from './utils/storage';

const DEFAULT_OPTIONS: GradingOptions = {
  strictness: 'standard',
  teacherNotes: '',
  customExamTitle: '',
};

async function readJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    if (res.status === 404) {
      throw new Error(
        'Grading API endpoint not found (404). Make sure the server/Vercel serverless functions under /api/ are deployed.',
      );
    }
    if (res.status === 413) {
      throw new Error(
        'The uploaded files are too large for a single request. Try uploading fewer pages per student or a smaller PDF.',
      );
    }
    if (res.status === 504) {
      throw new Error(
        'The server timed out (504) while processing the paper. Please try again—large multi-page scans may take fewer pages per batch.',
      );
    }
    throw new Error(
      res.ok
        ? 'Received an unexpected response from the server.'
        : `Server returned error ${res.status}. Please try again.`,
    );
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [sendingVerification, setSendingVerification] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('workspace');
  const [docSection, setDocSection] = useState<DocSection>({ type: 'summary' });
  const [exportOpen, setExportOpen] = useState(false);

  // Upload workspace state
  const [questionFiles, setQuestionFiles] = useState<UploadedPaperFile[]>([]);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [options, setOptions] = useState<GradingOptions>(DEFAULT_OPTIONS);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Grading execution state
  const [isGrading, setIsGrading] = useState(false);
  const [gradingPhase, setGradingPhase] = useState('');
  const [gradingCompletedCount, setGradingCompletedCount] = useState(0);
  const [gradingTotalCount, setGradingTotalCount] = useState(0);

  // Saved sessions & active report
  const [sessions, setSessions] = useState<GradingSession[]>(() => loadSavedSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const saved = loadSavedSessions();
    return saved[0]?.id ?? null;
  });

  // Track rubric from most recent grading run so single-student retries reuse it
  const latestRubricRef = useRef<ParsedQuestionPaper | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      setVerificationNotice(null);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user's saved sessions from Firestore once auth is ready & verified
  const currentUid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !user || !emailVerified) return;
    let cancelled = false;
    (async () => {
      try {
        await upsertUserProfile(user);
        const cloudSessions = await fetchUserSessions(user.uid);
        if (cancelled) return;
        if (cloudSessions.length > 0) {
          setSessions(cloudSessions);
          setActiveSessionId((prev) =>
            prev && cloudSessions.some((s) => s.id === prev) ? prev : cloudSessions[0].id,
          );
        }
      } catch (err) {
        console.error('Could not sync cloud sessions:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, currentUid, emailVerified, user]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setSessions([]);
    setActiveSessionId(null);
    setActiveView('workspace');
    setDocSection({ type: 'summary' });
  }, []);

  const handleResendVerification = useCallback(async () => {
    if (!user || sendingVerification) return;
    setSendingVerification(true);
    setVerificationNotice(null);
    try {
      await sendEmailVerification(user);
      setVerificationNotice(`Verification link sent to ${user.email}. Check your inbox.`);
    } catch {
      setVerificationNotice('Could not send right now. Please wait a minute and try again.');
    } finally {
      setSendingVerification(false);
    }
  }, [sendingVerification, user]);

  const handleRefreshVerification = useCallback(async () => {
    if (!user) return;
    await user.reload();
    const fresh = auth.currentUser;
    if (fresh?.emailVerified) {
      setEmailVerified(true);
      setVerificationNotice(null);
    } else {
      setVerificationNotice('Email is not verified yet. Click the link in your inbox, then check again.');
    }
  }, [user]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );

  const activeStats = useMemo(
    () =>
      activeSession ? computeClassSummary(activeSession.rubric, activeSession.results) : null,
    [activeSession],
  );

  useEffect(() => {
    persistSessions(sessions);
  }, [sessions]);

  // Clean up preview URLs on unmount only
  const latestFilesRef = useRef<UploadedPaperFile[]>([]);
  useEffect(() => {
    latestFilesRef.current = [
      ...questionFiles,
      ...submissions.flatMap((s) => s.files),
    ];
  }, [questionFiles, submissions]);

  useEffect(() => {
    return () => {
      revokeFilePreviews(latestFilesRef.current);
    };
  }, []);

  const handleAddQuestionFiles = useCallback(async (fileList: FileList | File[]) => {
    setUploadError(null);
    const arr = Array.from(fileList);
    try {
      const processedGroups = await Promise.all(arr.map((f) => processUploadedFile(f)));
      setQuestionFiles((prev) => [...prev, ...processedGroups.flat()]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load question paper file.');
    }
  }, []);

  const handleRemoveQuestionFile = useCallback((fileId: string) => {
    setQuestionFiles((prev) => {
      const target = prev.find((f) => f.id === fileId);
      if (target) revokeFilePreviews([target]);
      return prev.filter((f) => f.id !== fileId);
    });
  }, []);

  const handleAddAnswerFiles = useCallback(
    async (fileList: FileList | File[], groupAsOne: boolean) => {
      setUploadError(null);
      const arr = Array.from(fileList);
      try {
        const processedGroups = await Promise.all(
          arr.map(async (f) => ({
            originalName: f.name,
            files: await processUploadedFile(f),
          })),
        );
        const flatFiles = processedGroups.flatMap((g) => g.files);
        if (flatFiles.length === 0) return;

        if (groupAsOne) {
          const baseName = cleanStudentNameFromFilename(processedGroups[0].originalName);
          const nextSub: StudentSubmission = {
            id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            studentName: baseName,
            files: flatFiles,
            status: 'queued',
          };
          setSubmissions((prev) => [...prev, nextSub]);
        } else {
          const newSubs: StudentSubmission[] = processedGroups.map((group, idx) => ({
            id: `sub-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            studentName: cleanStudentNameFromFilename(group.originalName),
            files: group.files,
            status: 'queued',
          }));
          setSubmissions((prev) => [...prev, ...newSubs]);
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Could not load answer paper files.');
      }
    },
    [],
  );

  const handleAddFilesToSubmission = useCallback(
    async (submissionId: string, fileList: FileList | File[]) => {
      setUploadError(null);
      const arr = Array.from(fileList);
      try {
        const processedGroups = await Promise.all(arr.map((f) => processUploadedFile(f)));
        const flat = processedGroups.flat();
        setSubmissions((prev) =>
          prev.map((sub) =>
            sub.id === submissionId
              ? { ...sub, files: [...sub.files, ...flat], status: 'queued', error: undefined }
              : sub,
          ),
        );
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Could not attach additional page.');
      }
    },
    [],
  );

  const handleRenameSubmission = useCallback((submissionId: string, name: string) => {
    setSubmissions((prev) =>
      prev.map((sub) => (sub.id === submissionId ? { ...sub, studentName: name } : sub)),
    );
  }, []);

  const handleRemoveSubmission = useCallback((submissionId: string) => {
    setSubmissions((prev) => {
      const target = prev.find((s) => s.id === submissionId);
      if (target) revokeFilePreviews(target.files);
      return prev.filter((s) => s.id !== submissionId);
    });
  }, []);

  const handleRemoveFileFromSubmission = useCallback((submissionId: string, fileId: string) => {
    setSubmissions((prev) =>
      prev.map((sub) => {
        if (sub.id !== submissionId) return sub;
        const removed = sub.files.find((f) => f.id === fileId);
        if (removed) revokeFilePreviews([removed]);
        return { ...sub, files: sub.files.filter((f) => f.id !== fileId) };
      }),
    );
  }, []);

  const handleClearAll = useCallback(() => {
    revokeFilePreviews(questionFiles);
    submissions.forEach((s) => revokeFilePreviews(s.files));
    setQuestionFiles([]);
    setSubmissions([]);
    setOptions(DEFAULT_OPTIONS);
    setUploadError(null);
    latestRubricRef.current = null;
  }, [questionFiles, submissions]);

  const handleLoadSample = useCallback(async () => {
    setUploadError(null);
    try {
      const bundle = createSampleExamBundle();
      const qProcessed = await processUploadedFile(bundle.questionFile);
      const sProcessed: StudentSubmission[] = await Promise.all(
        bundle.answerFiles.map(async (item, idx) => {
          const processedFiles = await processUploadedFile(item.file);
          return {
            id: `sample-${Date.now()}-${idx}`,
            studentName: item.studentName,
            files: processedFiles,
            status: 'queued' as const,
          };
        }),
      );

      revokeFilePreviews(questionFiles);
      submissions.forEach((s) => revokeFilePreviews(s.files));
      setQuestionFiles(qProcessed);
      setSubmissions(sProcessed);
      setOptions({
        strictness: 'standard',
        teacherNotes: 'Require SI units and complete steps for full marks.',
        customExamTitle: 'Midterm Assessment — Forces & Kinematics',
      });
      setActiveView('workspace');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load sample exam.');
    }
  }, [questionFiles, submissions]);

  const gradeSingleSubmission = useCallback(
    async (
      sub: StudentSubmission,
      rubric: ParsedQuestionPaper,
      qpFiles: UploadedPaperFile[],
      gradingOpts: GradingOptions,
    ): Promise<GradedStudentReport> => {
      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentSubmission: {
            id: sub.id,
            studentName: sub.studentName.trim() || 'Student Submission',
            files: sub.files.map(stripFileForRequest),
          },
          rubric,
          options: {
            strictness: gradingOpts.strictness,
            teacherNotes: gradingOpts.teacherNotes,
          },
        }),
      });
      const data = await readJsonSafe<GradedStudentReport>(res);
      if (!res.ok) {
        throw new Error(data.error || `Failed to grade ${sub.studentName}.`);
      }
      return data;
    },
    [],
  );

  const handleStartGrading = useCallback(async () => {
    if (questionFiles.length === 0 || submissions.length === 0 || isGrading) return;

    setUploadError(null);
    setIsGrading(true);
    setGradingCompletedCount(0);
    setGradingTotalCount(submissions.length);
    setGradingPhase('Extracting questions and building unified rubric...');
    setSubmissions((prev) => prev.map((s) => ({ ...s, status: 'queued', error: undefined })));

    try {
      // Step 1: Parse canonical question paper rubric
      const parseRes = await fetch('/api/parse-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: questionFiles.map(stripFileForRequest),
          options: {
            strictness: options.strictness,
            teacherNotes: options.teacherNotes,
            customExamTitle: options.customExamTitle,
          },
        }),
      });
      const rubric = await readJsonSafe<ParsedQuestionPaper>(parseRes);
      if (!parseRes.ok) {
        throw new Error(rubric.error || 'Could not parse the question paper.');
      }
      latestRubricRef.current = rubric;

      // Step 2: Grade submissions with bounded concurrency (2 at a time)
      const results: GradedStudentReport[] = [];
      let completed = 0;
      let cursor = 0;
      const concurrency = Math.min(2, submissions.length);
      let firstError: string | null = null;

      const worker = async () => {
        while (cursor < submissions.length) {
          const index = cursor++;
          const sub = submissions[index];
          setGradingPhase(`Grading ${sub.studentName} (${completed + 1} of ${submissions.length})...`);
          setSubmissions((prev) =>
            prev.map((item) =>
              item.id === sub.id ? { ...item, status: 'grading', error: undefined } : item,
            ),
          );

          try {
            const report = await gradeSingleSubmission(sub, rubric, questionFiles, options);
            results.push(report);
            setSubmissions((prev) =>
              prev.map((item) =>
                item.id === sub.id
                  ? { ...item, studentName: report.studentName, status: 'done', error: undefined }
                  : item,
              ),
            );
          } catch (err) {
            const message = err instanceof Error ? err.message : `Failed to grade ${sub.studentName}.`;
            if (!firstError) firstError = message;
            setSubmissions((prev) =>
              prev.map((item) =>
                item.id === sub.id ? { ...item, status: 'error', error: message } : item,
              ),
            );
          } finally {
            completed++;
            setGradingCompletedCount(completed);
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      if (results.length > 0) {
        const now = new Date().toISOString();
        const newSession: GradingSession = {
          id: `session-${Date.now()}`,
          createdAt: now,
          updatedAt: now,
          examTitle: rubric.examTitle,
          subject: rubric.subject,
          strictness: options.strictness,
          teacherNotes: options.teacherNotes,
          rubric,
          results,
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(newSession.id);
        setDocSection({ type: 'summary' });

        if (user && emailVerified) {
          void saveUserSession(user, newSession).catch((err) => {
            console.error('Failed to persist session to cloud:', err);
          });
        }

        if (!firstError) {
          setActiveView('documentation');
        } else {
          setUploadError(
            `${results.length} of ${submissions.length} papers were graded and saved. Retry any failed paper below or open the report.`,
          );
        }
      } else if (firstError) {
        setUploadError(firstError);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Grading failed. Please try again.');
    } finally {
      setIsGrading(false);
      setGradingPhase('');
    }
  }, [emailVerified, gradeSingleSubmission, isGrading, options, questionFiles, submissions, user]);

  const handleRetrySubmission = useCallback(
    async (submissionId: string) => {
      const sub = submissions.find((s) => s.id === submissionId);
      const rubric = latestRubricRef.current || activeSession?.rubric;
      if (!sub || !rubric || isGrading) return;

      setUploadError(null);
      setIsGrading(true);
      setGradingTotalCount(1);
      setGradingCompletedCount(0);
      setGradingPhase(`Retrying ${sub.studentName}...`);
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === submissionId ? { ...item, status: 'grading', error: undefined } : item,
        ),
      );

      try {
        const report = await gradeSingleSubmission(sub, rubric, questionFiles, options);
        setSubmissions((prev) =>
          prev.map((item) =>
            item.id === submissionId
              ? { ...item, studentName: report.studentName, status: 'done', error: undefined }
              : item,
          ),
        );
        setGradingCompletedCount(1);

        if (activeSessionId) {
          let updatedForCloud: GradingSession | null = null;
          setSessions((prev) =>
            prev.map((s) => {
              if (s.id !== activeSessionId) return s;
              const filtered = s.results.filter((r) => r.submissionId !== report.submissionId);
              const next = {
                ...s,
                updatedAt: new Date().toISOString(),
                results: [...filtered, report],
              };
              updatedForCloud = next;
              return next;
            }),
          );
          if (updatedForCloud && user && emailVerified) {
            void updateUserSession(user, updatedForCloud).catch((err) => {
              console.error('Failed to sync retried paper to cloud:', err);
            });
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Retry failed.';
        setSubmissions((prev) =>
          prev.map((item) =>
            item.id === submissionId ? { ...item, status: 'error', error: message } : item,
          ),
        );
        setUploadError(message);
      } finally {
        setIsGrading(false);
        setGradingPhase('');
      }
    },
    [activeSession?.rubric, activeSessionId, emailVerified, gradeSingleSubmission, isGrading, options, questionFiles, submissions, user],
  );

  const handleUpdateQuestionScore = useCallback(
    (submissionId: string, questionId: string, newMarks: number, newFeedback: string) => {
      if (!activeSessionId) return;
      let updatedForCloud: GradingSession | null = null;
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== activeSessionId) return session;
          const updatedResults = session.results.map((report) => {
            if (report.submissionId !== submissionId) return report;
            const updatedQuestions = report.questions.map((q) => {
              if (q.questionId !== questionId) return q;
              return {
                ...q,
                awardedMarks: newMarks,
                status: deriveStatusFromScore(newMarks, q.maxMarks, q.studentAnswerTranscript),
                teacherFeedback: newFeedback || q.teacherFeedback,
                teacherOverride: true,
              };
            });
            return recalculateStudentReport(report, updatedQuestions);
          });
          const next = {
            ...session,
            updatedAt: new Date().toISOString(),
            results: updatedResults,
          };
          updatedForCloud = next;
          return next;
        }),
      );
      if (updatedForCloud && user && emailVerified) {
        void updateUserSession(user, updatedForCloud).catch((err) => {
          console.error('Failed to update session in cloud:', err);
        });
      }
    },
    [activeSessionId, emailVerified, user],
  );

  const handleSelectHistorySession = useCallback((sessionId: string) => {
    setActiveSessionId(sessionId);
    setDocSection({ type: 'summary' });
    setActiveView('documentation');
  }, []);

  const handleDeleteHistorySession = useCallback(
    (sessionId: string) => {
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== sessionId);
        if (activeSessionId === sessionId) {
          setActiveSessionId(next[0]?.id ?? null);
          if (next.length === 0) setActiveView('workspace');
        }
        return next;
      });
      if (user && emailVerified) {
        void deleteUserSession(user, sessionId).catch((err) => {
          console.error('Failed to delete session in cloud:', err);
        });
      }
    },
    [activeSessionId, emailVerified, user],
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F8F6] px-6">
        <img
          src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
          alt="Enlight logo"
          className="h-14 w-14 rounded-full object-contain"
        />
        <Loader2 className="mt-5 h-5 w-5 animate-spin text-[#1E3A8A]" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F8F6] text-[#18181B]">
      <TopBar
        activeView={activeView}
        onNavigate={(view) => {
          if ((view === 'documentation' || view === 'leaderboard') && !activeSession) return;
          setActiveView(view);
        }}
        hasActiveSession={Boolean(activeSession && activeStats)}
        historyCount={sessions.length}
        onOpenExport={() => setExportOpen(true)}
        onLoadSample={handleLoadSample}
        isGrading={isGrading}
        user={{
          displayName: user.displayName || user.email?.split('@')[0] || 'Teacher',
          email: user.email || '',
          photoURL: user.photoURL,
        }}
        onSignOut={handleSignOut}
      />

      {!emailVerified && (
        <div className="no-print border-b border-[#ECD6A4] bg-[#FDF8EC]">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs text-[#92400E] lg:px-10">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0" />
              <span>
                {verificationNotice ||
                  `Verify ${user.email} to sync graded reports across devices. Your work is still saved locally.`}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={sendingVerification}
                onClick={handleResendVerification}
                className="cursor-pointer font-semibold underline hover:text-[#78350F] disabled:opacity-50"
              >
                {sendingVerification ? 'Sending...' : 'Resend link'}
              </button>
              <button
                type="button"
                onClick={handleRefreshVerification}
                className="cursor-pointer rounded border border-[#ECD6A4] bg-white px-2.5 py-1 font-medium text-[#92400E] hover:bg-[#FEFCE8]"
              >
                I&apos;ve verified
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1">
        {activeView === 'workspace' && (
          <UploadWorkspace
            questionFiles={questionFiles}
            submissions={submissions}
            options={options}
            isGrading={isGrading}
            gradingPhase={gradingPhase}
            gradingCompletedCount={gradingCompletedCount}
            gradingTotalCount={gradingTotalCount}
            uploadError={uploadError}
            onDismissError={() => setUploadError(null)}
            onAddQuestionFiles={handleAddQuestionFiles}
            onRemoveQuestionFile={handleRemoveQuestionFile}
            onAddAnswerFiles={handleAddAnswerFiles}
            onAddFilesToSubmission={handleAddFilesToSubmission}
            onRenameSubmission={handleRenameSubmission}
            onRemoveSubmission={handleRemoveSubmission}
            onRemoveFileFromSubmission={handleRemoveFileFromSubmission}
            onOptionsChange={setOptions}
            onStartGrading={handleStartGrading}
            onRetrySubmission={handleRetrySubmission}
            onLoadSample={handleLoadSample}
            onClearAll={handleClearAll}
            hasActiveSession={Boolean(activeSession)}
            onOpenReport={() => {
              setDocSection({ type: 'summary' });
              setActiveView('documentation');
            }}
          />
        )}

        {activeView === 'documentation' && activeSession && activeStats && (
          <DocumentationView
            session={activeSession}
            stats={activeStats}
            activeSection={docSection}
            onSelectSection={setDocSection}
            onUpdateQuestionScore={handleUpdateQuestionScore}
            onBackToWorkspace={() => setActiveView('workspace')}
          />
        )}

        {activeView === 'leaderboard' && activeSession && activeStats && (
          <LeaderboardPanel
            examTitle={activeSession.examTitle}
            stats={activeStats}
            standalone
            onSelectStudent={(submissionId) => {
              setDocSection({ type: 'student', submissionId });
              setActiveView('documentation');
            }}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectHistorySession}
            onDeleteSession={handleDeleteHistorySession}
            onStartNew={() => setActiveView('workspace')}
          />
        )}
      </div>

      <footer className="no-print mt-12 border-t border-[#E4E2DC] bg-[#F8F8F6]">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-[#71717A] lg:px-10">
          <span className="inline-flex items-center gap-2">
            <img
              src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
              alt="Enlight logo"
              className="h-5 w-5 shrink-0 rounded-full object-contain"
            />
            <span>Enlight grade exam papers · Teacher-style exam evaluation &amp; reporting</span>
          </span>
          <span>Reports are stored locally in your browser.</span>
        </div>
      </footer>

      {activeSession && activeStats && (
        <ExportModal
          isOpen={exportOpen}
          onClose={() => setExportOpen(false)}
          session={activeSession}
          stats={activeStats}
          onPrintView={() => window.print()}
        />
      )}
    </div>
  );
}
