import type {
  ClassSummaryStats,
  GradedQuestionResult,
  GradedStudentReport,
  ParsedQuestionPaper,
  QuestionClassMetric,
  QuestionStatus,
  RankedStudentEntry,
} from '../types';

export function formatScore(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1).replace(/\.0$/, '');
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace(/\.0$/, '')}%`;
}

export function deriveStatusFromScore(awarded: number, maxMarks: number, transcript: string): QuestionStatus {
  const clean = transcript.trim().toLowerCase();
  if (awarded === 0 && (clean === '' || clean === 'no answer' || clean === 'not attempted')) {
    return 'unanswered';
  }
  if (maxMarks > 0 && awarded >= maxMarks - 0.001) return 'correct';
  if (awarded > 0) return 'partial';
  return 'incorrect';
}

export interface GradeBand {
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  division: string;
  range: string;
  shortRange: string;
  minPct: number;
  description: string;
  textClass: string;
  barClass: string;
}

export const PASS_PERCENTAGE_THRESHOLD = 35;

export const GRADE_SCALE: GradeBand[] = [
  {
    grade: 'A',
    division: 'Distinction',
    range: '75% and above',
    shortRange: '75%+',
    minPct: 75,
    description: 'top marks',
    textClass: 'text-[#166534]',
    barClass: 'bg-[#166534]',
  },
  {
    grade: 'B',
    division: 'First Class',
    range: '60% – 74%',
    shortRange: '60–74%',
    minPct: 60,
    description: 'good, steady marks',
    textClass: 'text-[#1E3A8A]',
    barClass: 'bg-[#1E3A8A]',
  },
  {
    grade: 'C',
    division: 'Second Class',
    range: '45% – 59%',
    shortRange: '45–59%',
    minPct: 45,
    description: 'fair marks',
    textClass: 'text-[#92400E]',
    barClass: 'bg-[#B45309]',
  },
  {
    grade: 'D',
    division: 'Pass Class',
    range: '35% – 44%',
    shortRange: '35–44%',
    minPct: 35,
    description: 'lowest passing range',
    textClass: 'text-[#9A3412]',
    barClass: 'bg-[#C2410C]',
  },
  {
    grade: 'E',
    division: 'Fail',
    range: 'Below 35%',
    shortRange: '<35%',
    minPct: 0,
    description: 'needs re-exam or supplementary test',
    textClass: 'text-[#991B1B]',
    barClass: 'bg-[#991B1B]',
  },
];

export function getGradeFromPercentage(percentage: number): GradeBand {
  for (const band of GRADE_SCALE) {
    if (percentage >= band.minPct) return band;
  }
  return GRADE_SCALE[GRADE_SCALE.length - 1];
}

export function recalculateStudentReport(
  report: GradedStudentReport,
  updatedQuestions: GradedQuestionResult[],
): GradedStudentReport {
  const totalPossible = updatedQuestions.reduce((sum, q) => sum + q.maxMarks, 0);
  const totalAwarded = Math.round(updatedQuestions.reduce((sum, q) => sum + q.awardedMarks, 0) * 10) / 10;
  const percentage = totalPossible > 0 ? Math.round((totalAwarded / totalPossible) * 1000) / 10 : 0;
  const gradeBand = getGradeFromPercentage(percentage);

  return {
    ...report,
    questions: updatedQuestions,
    totalAwarded,
    totalPossible,
    percentage,
    letterGrade: gradeBand.grade,
    gradeLabel: gradeBand.division,
  };
}

export function computeClassSummary(
  rubric: ParsedQuestionPaper,
  reports: GradedStudentReport[],
): ClassSummaryStats {
  const studentCount = reports.length;
  const totalPossible = rubric.totalMarks || reports[0]?.totalPossible || 0;

  const sortedReports = [...reports].sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    if (b.totalAwarded !== a.totalAwarded) return b.totalAwarded - a.totalAwarded;
    return a.studentName.localeCompare(b.studentName);
  });

  // Tie-aware standard competition ranking (1, 1, 3)
  const scoreFreq = new Map<number, number>();
  for (const r of sortedReports) {
    scoreFreq.set(r.percentage, (scoreFreq.get(r.percentage) ?? 0) + 1);
  }

  let currentRank = 1;
  const ranked: RankedStudentEntry[] = sortedReports.map((report, idx) => {
    if (idx > 0 && sortedReports[idx - 1].percentage !== report.percentage) {
      currentRank = idx + 1;
    }
    let correctCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    for (const q of report.questions) {
      if (q.status === 'correct') correctCount++;
      else if (q.status === 'partial') partialCount++;
      else if (q.status === 'incorrect') incorrectCount++;
      else unansweredCount++;
    }
    return {
      rank: currentRank,
      isTied: (scoreFreq.get(report.percentage) ?? 0) > 1,
      report,
      correctCount,
      partialCount,
      incorrectCount,
      unansweredCount,
    };
  });

  const percentages = sortedReports.map((r) => r.percentage);
  const scores = sortedReports.map((r) => r.totalAwarded);

  const averageScore = studentCount > 0 ? scores.reduce((a, b) => a + b, 0) / studentCount : 0;
  const averagePct = studentCount > 0 ? percentages.reduce((a, b) => a + b, 0) / studentCount : 0;

  let medianPct = 0;
  if (studentCount > 0) {
    const mid = Math.floor(studentCount / 2);
    medianPct =
      studentCount % 2 === 1 ? percentages[mid] : (percentages[mid - 1] + percentages[mid]) / 2;
  }

  const highestScore = studentCount > 0 ? sortedReports[0].totalAwarded : 0;
  const highestPct = studentCount > 0 ? sortedReports[0].percentage : 0;
  const lowestScore = studentCount > 0 ? sortedReports[studentCount - 1].totalAwarded : 0;
  const lowestPct = studentCount > 0 ? sortedReports[studentCount - 1].percentage : 0;
  const passCount = sortedReports.filter((r) => r.percentage >= PASS_PERCENTAGE_THRESHOLD).length;
  const passRatePct = studentCount > 0 ? (passCount / studentCount) * 100 : 0;

  const distribution = GRADE_SCALE.map((band) => ({
    label: `Grade ${band.grade}`,
    grade: band.grade,
    division: band.division,
    range: band.range,
    description: band.description,
    count: sortedReports.filter((r) => getGradeFromPercentage(r.percentage).grade === band.grade)
      .length,
  }));

  const questionMetrics: QuestionClassMetric[] = rubric.questions.map((rubricQ) => {
    const qScores: number[] = [];
    let fullCreditCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const mistakes: string[] = [];

    for (const report of reports) {
      const qRes = report.questions.find((q) => q.questionId === rubricQ.id);
      if (!qRes) {
        unansweredCount++;
        qScores.push(0);
        continue;
      }
      qScores.push(qRes.awardedMarks);
      if (qRes.status === 'correct') fullCreditCount++;
      else if (qRes.status === 'partial') partialCount++;
      else if (qRes.status === 'incorrect') incorrectCount++;
      else unansweredCount++;

      for (const c of qRes.corrections) {
        if (c && mistakes.length < 6 && !mistakes.includes(c)) {
          mistakes.push(c);
        }
      }
    }

    const avg = studentCount > 0 ? qScores.reduce((a, b) => a + b, 0) / studentCount : 0;
    const avgPct = rubricQ.maxMarks > 0 ? (avg / rubricQ.maxMarks) * 100 : 0;

    return {
      questionId: rubricQ.id,
      questionNumber: rubricQ.number,
      prompt: rubricQ.prompt,
      maxMarks: rubricQ.maxMarks,
      averageScore: Math.round(avg * 10) / 10,
      averagePct: Math.round(avgPct * 10) / 10,
      fullCreditCount,
      partialCount,
      incorrectCount,
      unansweredCount,
      commonMistakes: mistakes.slice(0, 3),
    };
  });

  return {
    studentCount,
    totalPossible,
    averageScore: Math.round(averageScore * 10) / 10,
    averagePct: Math.round(averagePct * 10) / 10,
    medianPct: Math.round(medianPct * 10) / 10,
    highestScore,
    highestPct,
    lowestScore,
    lowestPct,
    passRatePct: Math.round(passRatePct * 10) / 10,
    distribution,
    questionMetrics,
    ranked,
  };
}

export function statusMeta(status: QuestionStatus): {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
} {
  switch (status) {
    case 'correct':
      return {
        label: 'Correct',
        textClass: 'text-[#166534]',
        bgClass: 'bg-[#F0F9F3]',
        borderClass: 'border-[#C4E3CD]',
      };
    case 'partial':
      return {
        label: 'Partial',
        textClass: 'text-[#92400E]',
        bgClass: 'bg-[#FDF8EC]',
        borderClass: 'border-[#ECD6A4]',
      };
    case 'unanswered':
      return {
        label: 'Unanswered',
        textClass: 'text-[#52525B]',
        bgClass: 'bg-[#F4F4F5]',
        borderClass: 'border-[#E4E4E7]',
      };
    default:
      return {
        label: 'Needs Correction',
        textClass: 'text-[#991B1B]',
        bgClass: 'bg-[#FDF2F2]',
        borderClass: 'border-[#ECC5C5]',
      };
  }
}

export function cleanStudentNameFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\b(answer|answers|sheet|paper|exam|submission|final|scan|copy|pdf|page\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return withoutExt || 'Student Submission';
  return cleaned
    .split(' ')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateReadable(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function slugifyFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'enlight-grade-exam-papers-report'
  );
}
