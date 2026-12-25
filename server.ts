import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

type IncomingFile = {
  id?: string;
  name: string;
  mimeType: string;
  size?: number;
  base64?: string;
  textContent?: string;
};

type RubricQuestionInput = {
  id: string;
  number: string;
  section?: string;
  prompt: string;
  maxMarks: number;
  expectedKeyPoints: string[];
  modelAnswer: string;
  markingCriteria: string;
};

type ParsedRubricInput = {
  examTitle: string;
  subject: string;
  totalMarks: number;
  instructions: string;
  questions: RubricQuestionInput[];
};

type GradingStrictness = 'encouraging' | 'standard' | 'strict';

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

function normalizeMimeType(mime: string, name: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_IMAGE_TYPES.has(lower)) return lower;
  if (lower === 'application/pdf') return 'application/pdf';
  if (lower.startsWith('text/')) return lower;
  const ext = path.extname(name || '').toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'text/plain';
}

function fileToContentBlocks(file: IncomingFile, label: string): ContentBlock[] {
  const mime = normalizeMimeType(file.mimeType, file.name);
  const safeName = String(file.name || 'document').slice(0, 120);

  if (typeof file.textContent === 'string' && file.textContent.trim().length > 0) {
    return [
      {
        type: 'text',
        text: `[${label}: ${safeName}]\n${file.textContent.slice(0, 200000)}`,
      },
    ];
  }

  if (typeof file.base64 === 'string' && file.base64.trim().length > 0) {
    const cleanBase64 = file.base64.replace(/^data:[^;]+;base64,/, '');
    if (ALLOWED_IMAGE_TYPES.has(mime)) {
      return [
        { type: 'text', text: `[${label} Image: ${safeName}]` },
        { type: 'image', mime_type: mime, data: cleanBase64 },
      ];
    }
    if (mime === 'application/pdf') {
      return [
        { type: 'text', text: `[${label} PDF: ${safeName}]` },
        { type: 'document', mime_type: 'application/pdf', data: cleanBase64 },
      ];
    }
  }

  return [];
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const cleaned = (rawText || '').trim();
  if (!cleaned) {
    throw new Error('Empty response received from grading model.');
  }
  const unfenced = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as T;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 500,
      message: 'API key is not configured. Please verify your key in Settings > Secrets.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: 'API key could not be verified. Please check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Grading capacity is temporarily busy. Please wait a moment and try again.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'The requested grading model is unavailable. Please try again later.',
    };
  }
  return {
    status: 500,
    message: raw.length > 260 ? raw.slice(0, 260) + '...' : raw,
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /429|500|502|503|504|temporarily|overloaded|fetch failed/i.test(msg);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 900 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function computeLetterGrade(pct: number): string {
  if (pct >= 93) return 'A';
  if (pct >= 90) return 'A-';
  if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B';
  if (pct >= 80) return 'B-';
  if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C';
  if (pct >= 70) return 'C-';
  if (pct >= 67) return 'D+';
  if (pct >= 60) return 'D';
  return 'F';
}

function clampMarks(awarded: number, maxMarks: number): number {
  const num = Number.isFinite(awarded) ? awarded : 0;
  const clamped = Math.max(0, Math.min(maxMarks, num));
  return Math.round(clamped * 2) / 2;
}

function deriveQuestionStatus(
  awarded: number,
  maxMarks: number,
  rawStatus: string,
  transcript: string,
): 'correct' | 'partial' | 'incorrect' | 'unanswered' {
  const normalizedTranscript = (transcript || '').trim().toLowerCase();
  if (
    rawStatus === 'unanswered' ||
    (awarded === 0 &&
      (normalizedTranscript === '' ||
        normalizedTranscript === 'no answer' ||
        normalizedTranscript === 'not attempted' ||
        normalizedTranscript === 'blank'))
  ) {
    return 'unanswered';
  }
  if (maxMarks > 0 && awarded >= maxMarks - 0.001) return 'correct';
  if (awarded > 0) return 'partial';
  return 'incorrect';
}

const STRICTNESS_GUIDANCE: Record<GradingStrictness, string> = {
  encouraging:
    'Be encouraging and generous with partial credit when the student demonstrates conceptual understanding even if wording, minor arithmetic, or units have small slips. Always clearly point out mistakes so they learn.',
  standard:
    'Grade fairly like an experienced classroom teacher. Award full marks for complete, accurate answers; award proportional partial credit for sound methods or partially complete explanations; deduct marks for missing steps, wrong units, or factual errors.',
  strict:
    'Grade rigorously like an official exam board moderator. Require precise terminology, complete derivations/justifications, correct units, and accurate final answers for full marks. Be exact about every deduction.',
};

const PARSE_RUBRIC_SCHEMA = {
  type: 'object',
  properties: {
    examTitle: { type: 'string' },
    subject: { type: 'string' },
    instructions: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'string', description: 'Canonical label like Q1, Q2, 1a, 1b' },
          section: { type: 'string' },
          prompt: { type: 'string', description: 'Clean transcription of the question prompt' },
          maxMarks: { type: 'number', description: 'Maximum marks for this question' },
          expectedKeyPoints: {
            type: 'array',
            items: { type: 'string' },
            description: 'Essential concepts, steps, or facts required for full marks',
          },
          modelAnswer: { type: 'string', description: 'Clear, concise teacher reference answer' },
          markingCriteria: { type: 'string', description: 'How partial credit should be allocated' },
        },
        required: ['number', 'prompt', 'maxMarks', 'expectedKeyPoints', 'modelAnswer', 'markingCriteria'],
      },
    },
  },
  required: ['examTitle', 'subject', 'instructions', 'questions'],
};

const GRADE_STUDENT_SCHEMA = {
  type: 'object',
  properties: {
    detectedName: {
      type: 'string',
      description: 'Student name written on the answer sheet if visible, otherwise empty string',
    },
    summaryRemark: {
      type: 'string',
      description: 'Warm, authoritative 2-3 sentence overall teacher evaluation of this paper',
    },
    strengths: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 concrete strengths shown in this student submission',
    },
    areasToImprove: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 specific, actionable study recommendations based on mistakes',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string', description: 'Exact questionId from the rubric' },
          awardedMarks: { type: 'number', description: 'Score awarded (supports half-points like 2.5)' },
          status: {
            type: 'string',
            description: 'One of: correct, partial, incorrect, unanswered',
          },
          studentAnswerTranscript: {
            type: 'string',
            description: 'Accurate transcription of what the student wrote for this question',
          },
          teacherFeedback: {
            type: 'string',
            description: 'Direct, constructive teacher explanation of why this score was awarded',
          },
          corrections: {
            type: 'array',
            items: { type: 'string' },
            description: 'Bullet-ready specific corrections, missing steps, or conceptual fixes. Empty if fully correct.',
          },
          modelAnswer: {
            type: 'string',
            description: 'Concise model answer demonstrating how to earn full marks',
          },
          keyPointsHit: {
            type: 'array',
            items: { type: 'string' },
          },
          keyPointsMissed: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'questionId',
          'awardedMarks',
          'status',
          'studentAnswerTranscript',
          'teacherFeedback',
          'corrections',
          'modelAnswer',
          'keyPointsHit',
          'keyPointsMissed',
        ],
      },
    },
  },
  required: ['detectedName', 'summaryRemark', 'strengths', 'areasToImprove', 'questions'],
};

const app = express();
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/parse-questions', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      files?: IncomingFile[];
      options?: { strictness?: GradingStrictness; teacherNotes?: string; customExamTitle?: string };
    };

    const files = Array.isArray(body?.files) ? body.files : [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please upload at least one question paper file.' });
      return;
    }

    const contentBlocks: ContentBlock[] = [];
    for (const file of files) {
      contentBlocks.push(...fileToContentBlocks(file, 'Question Paper'));
    }
    if (contentBlocks.length === 0) {
      res.status(400).json({ error: 'Uploaded question paper files could not be read.' });
      return;
    }

    const teacherNotes = (body?.options?.teacherNotes || '').trim();
    const customExamTitle = (body?.options?.customExamTitle || '').trim();

    contentBlocks.push({
      type: 'text',
      text: [
        'Analyze this question paper thoroughly and extract every distinct gradable question (splitting sub-parts like 1a, 1b into separate entries when they carry separate marks or distinct answers).',
        'If explicit mark allocations are not printed on the paper, assign fair, realistic academic marks proportional to difficulty.',
        customExamTitle ? `Preferred exam title: ${customExamTitle}` : '',
        teacherNotes ? `Teacher instructions/rubric notes: ${teacherNotes}` : '',
        'Return a complete, accurate rubric JSON object with expectedKeyPoints, a concise modelAnswer, and partial-credit markingCriteria for every question.',
      ]
        .filter(Boolean)
        .join('\n'),
    });

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: contentBlocks,
        system_instruction:
          'You are an experienced academic examiner preparing an official marking scheme. Transcribe questions faithfully, infer clean labels (Q1, Q2, or 1a, 1b), ensure marks are positive numbers, and write clear reference answers.',
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PARSE_RUBRIC_SCHEMA,
        },
        store: false,
      }),
    );

    const parsed = parseJsonResponse<{
      examTitle: string;
      subject: string;
      instructions: string;
      questions: Array<{
        number: string;
        section?: string;
        prompt: string;
        maxMarks: number;
        expectedKeyPoints: string[];
        modelAnswer: string;
        markingCriteria: string;
      }>;
    }>(interaction.output_text);

    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(422).json({
        error: 'Could not detect any gradable questions in the uploaded question paper. Please check the file legibility.',
      });
      return;
    }

    const questions: RubricQuestionInput[] = parsed.questions.map((q, idx) => {
      const safeMarks = Number(q.maxMarks);
      return {
        id: `q-${idx + 1}`,
        number: (q.number || `Q${idx + 1}`).trim(),
        section: q.section ? q.section.trim() : undefined,
        prompt: (q.prompt || `Question ${idx + 1}`).trim(),
        maxMarks: Number.isFinite(safeMarks) && safeMarks > 0 ? Math.round(safeMarks * 2) / 2 : 5,
        expectedKeyPoints: Array.isArray(q.expectedKeyPoints) ? q.expectedKeyPoints.filter(Boolean) : [],
        modelAnswer: (q.modelAnswer || '').trim(),
        markingCriteria: (q.markingCriteria || 'Award marks proportionally for accurate steps and reasoning.').trim(),
      };
    });

    const totalMarks = questions.reduce((sum, q) => sum + q.maxMarks, 0);

    res.json({
      examTitle: customExamTitle || (parsed.examTitle || 'Graded Examination').trim(),
      subject: (parsed.subject || 'General Assessment').trim(),
      instructions: (parsed.instructions || '').trim(),
      totalMarks,
      questions,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/grade', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      questionPaperFiles?: IncomingFile[];
      studentSubmission?: {
        id: string;
        studentName: string;
        files: IncomingFile[];
      };
      rubric?: ParsedRubricInput;
      options?: {
        strictness?: GradingStrictness;
        teacherNotes?: string;
      };
    };

    const rubric = body?.rubric;
    const submission = body?.studentSubmission;
    if (!rubric || !Array.isArray(rubric.questions) || rubric.questions.length === 0) {
      res.status(400).json({ error: 'A parsed question rubric is required before grading.' });
      return;
    }
    if (!submission || !Array.isArray(submission.files) || submission.files.length === 0) {
      res.status(400).json({ error: 'No answer paper files were provided for this student.' });
      return;
    }

    const strictness: GradingStrictness =
      body?.options?.strictness === 'encouraging' || body?.options?.strictness === 'strict'
        ? body.options.strictness
        : 'standard';
    const teacherNotes = (body?.options?.teacherNotes || '').trim();

    const contentBlocks: ContentBlock[] = [];

    // Include question paper files if supplied for diagrams/formulas reference
    if (Array.isArray(body.questionPaperFiles)) {
      for (const qpFile of body.questionPaperFiles) {
        contentBlocks.push(...fileToContentBlocks(qpFile, 'Question Paper Reference'));
      }
    }

    for (const file of submission.files) {
      contentBlocks.push(...fileToContentBlocks(file, 'Student Answer Paper'));
    }

    if (contentBlocks.length === 0) {
      res.status(400).json({ error: 'Student answer paper files could not be read.' });
      return;
    }

    const rubricText = rubric.questions
      .map((q) => {
        const keyPoints = q.expectedKeyPoints.length > 0 ? q.expectedKeyPoints.join('; ') : 'Standard complete reasoning';
        return [
          `questionId: ${q.id}`,
          `number: ${q.number}`,
          `maxMarks: ${q.maxMarks}`,
          `prompt: ${q.prompt}`,
          `expectedKeyPoints: ${keyPoints}`,
          `markingCriteria: ${q.markingCriteria}`,
          `referenceAnswer: ${q.modelAnswer}`,
        ].join('\n');
      })
      .join('\n\n---\n\n');

    contentBlocks.push({
      type: 'text',
      text: [
        `Grade the student answer paper above for student label "${submission.studentName}".`,
        `Exam: ${rubric.examTitle} (${rubric.subject})`,
        `Grading policy: ${STRICTNESS_GUIDANCE[strictness]}`,
        teacherNotes ? `Additional teacher notes: ${teacherNotes}` : '',
        'Return an entry in `questions` for EVERY single `questionId` listed in the canonical rubric below (in the exact same order). Do NOT omit unanswered questions—mark them with status "unanswered", awardedMarks 0, and provide the model answer and study correction.',
        'For handwritten or photographed sheets, read every visible line carefully, transcribe the student work faithfully, and verify arithmetic, algebra, units, definitions, and spelling/clarity as appropriate.',
        '',
        'CANONICAL RUBRIC:',
        rubricText,
      ]
        .filter((line) => line !== undefined)
        .join('\n'),
    });

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: contentBlocks,
        system_instruction:
          'You are a thoughtful, thorough, and fair teacher grading a student exam paper. Give clear, human, encouraging-yet-honest feedback. Every deduction must be explicitly explained with concrete corrections showing the student exactly how to fix their answer. Never invent student text that is not on the page. Always stay strictly within each question maxMarks.',
        generation_config: {
          thinking_level: 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GRADE_STUDENT_SCHEMA,
        },
        store: false,
      }),
    );

    const graded = parseJsonResponse<{
      detectedName?: string;
      summaryRemark: string;
      strengths: string[];
      areasToImprove: string[];
      questions: Array<{
        questionId: string;
        awardedMarks: number;
        status: string;
        studentAnswerTranscript: string;
        teacherFeedback: string;
        corrections: string[];
        modelAnswer: string;
        keyPointsHit: string[];
        keyPointsMissed: string[];
      }>;
    }>(interaction.output_text);

    const responseMap = new Map(
      (Array.isArray(graded.questions) ? graded.questions : []).map((q) => [q.questionId, q]),
    );

    const mergedQuestions = rubric.questions.map((rubricQ) => {
      const found = responseMap.get(rubricQ.id);
      if (!found) {
        return {
          questionId: rubricQ.id,
          questionNumber: rubricQ.number,
          questionPrompt: rubricQ.prompt,
          maxMarks: rubricQ.maxMarks,
          awardedMarks: 0,
          status: 'unanswered' as const,
          studentAnswerTranscript: '',
          teacherFeedback: 'No response was detected for this question on the submitted paper.',
          corrections: ['Attempt this question by addressing each required key point below.'],
          modelAnswer: rubricQ.modelAnswer,
          keyPointsHit: [],
          keyPointsMissed: rubricQ.expectedKeyPoints,
        };
      }

      const awardedMarks = clampMarks(Number(found.awardedMarks), rubricQ.maxMarks);
      const status = deriveQuestionStatus(
        awardedMarks,
        rubricQ.maxMarks,
        found.status,
        found.studentAnswerTranscript,
      );

      return {
        questionId: rubricQ.id,
        questionNumber: rubricQ.number,
        questionPrompt: rubricQ.prompt,
        maxMarks: rubricQ.maxMarks,
        awardedMarks,
        status,
        studentAnswerTranscript: (found.studentAnswerTranscript || '').trim(),
        teacherFeedback: (found.teacherFeedback || '').trim(),
        corrections: Array.isArray(found.corrections) ? found.corrections.filter(Boolean) : [],
        modelAnswer: (found.modelAnswer || rubricQ.modelAnswer || '').trim(),
        keyPointsHit: Array.isArray(found.keyPointsHit) ? found.keyPointsHit.filter(Boolean) : [],
        keyPointsMissed: Array.isArray(found.keyPointsMissed) ? found.keyPointsMissed.filter(Boolean) : [],
      };
    });

    const totalPossible = rubric.questions.reduce((sum, q) => sum + q.maxMarks, 0);
    const totalAwarded = Math.round(mergedQuestions.reduce((sum, q) => sum + q.awardedMarks, 0) * 10) / 10;
    const percentage = totalPossible > 0 ? Math.round((totalAwarded / totalPossible) * 1000) / 10 : 0;

    const cleanDetectedName = (graded.detectedName || '').trim();
    const looksGeneric = /^(answer|sheet|paper|page|scan|img|image|photo|doc|document|submission|student\s*\d+)/i.test(
      submission.studentName,
    );
    const finalStudentName = looksGeneric && cleanDetectedName ? cleanDetectedName : submission.studentName;

    res.json({
      submissionId: submission.id,
      studentName: finalStudentName,
      detectedName: cleanDetectedName || undefined,
      sourceFileNames: submission.files.map((f) => f.name),
      totalAwarded,
      totalPossible,
      percentage,
      letterGrade: computeLetterGrade(percentage),
      summaryRemark: (graded.summaryRemark || '').trim(),
      strengths: Array.isArray(graded.strengths) ? graded.strengths.filter(Boolean) : [],
      areasToImprove: Array.isArray(graded.areasToImprove) ? graded.areasToImprove.filter(Boolean) : [],
      questions: mergedQuestions,
      gradedAt: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Enlight grade exam papers server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
