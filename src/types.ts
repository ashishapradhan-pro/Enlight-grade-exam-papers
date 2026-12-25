export type GradingStrictness = 'encouraging' | 'standard' | 'strict';

export type QuestionStatus = 'correct' | 'partial' | 'incorrect' | 'unanswered';

export interface UploadedPaperFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface StudentSubmission {
  id: string;
  studentName: string;
  files: UploadedPaperFile[];
  status: 'queued' | 'grading' | 'done' | 'error';
  error?: string;
}

export interface RubricQuestion {
  id: string;
  number: string;
  section?: string;
  prompt: string;
  maxMarks: number;
  expectedKeyPoints: string[];
  modelAnswer: string;
  markingCriteria: string;
}

export interface ParsedQuestionPaper {
  examTitle: string;
  subject: string;
  totalMarks: number;
  instructions: string;
  questions: RubricQuestion[];
}

export interface GradedQuestionResult {
  questionId: string;
  questionNumber: string;
  questionPrompt: string;
  maxMarks: number;
  awardedMarks: number;
  status: QuestionStatus;
  studentAnswerTranscript: string;
  teacherFeedback: string;
  corrections: string[];
  modelAnswer: string;
  keyPointsHit: string[];
  keyPointsMissed: string[];
  teacherOverride?: boolean;
}

export interface GradedStudentReport {
  submissionId: string;
  studentName: string;
  detectedName?: string;
  sourceFileNames: string[];
  totalAwarded: number;
  totalPossible: number;
  percentage: number;
  letterGrade?: string;
  gradeLabel?: string;
  summaryRemark: string;
  strengths: string[];
  areasToImprove: string[];
  questions: GradedQuestionResult[];
  gradedAt: string;
}

export interface GradingOptions {
  strictness: GradingStrictness;
  teacherNotes: string;
  customExamTitle?: string;
}

export interface GradingSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  examTitle: string;
  subject: string;
  strictness: GradingStrictness;
  teacherNotes: string;
  rubric: ParsedQuestionPaper;
  results: GradedStudentReport[];
}

export interface RankedStudentEntry {
  rank: number;
  isTied: boolean;
  report: GradedStudentReport;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
}

export interface QuestionClassMetric {
  questionId: string;
  questionNumber: string;
  prompt: string;
  maxMarks: number;
  averageScore: number;
  averagePct: number;
  fullCreditCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  commonMistakes: string[];
}

export interface ClassSummaryStats {
  studentCount: number;
  totalPossible: number;
  averageScore: number;
  averagePct: number;
  medianPct: number;
  highestScore: number;
  highestPct: number;
  lowestScore: number;
  lowestPct: number;
  passRatePct: number;
  distribution: {
    label: string;
    grade: string;
    division: string;
    range: string;
    description: string;
    count: number;
  }[];
  questionMetrics: QuestionClassMetric[];
  ranked: RankedStudentEntry[];
}
