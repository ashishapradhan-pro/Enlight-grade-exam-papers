import {
  gradeStudentSubmission,
  mapGeminiError,
  type GradingStrictness,
  type IncomingFile,
  type ParsedRubricInput,
} from './_gradingCore.js';

export const maxDuration = 60;

export default async function handler(
  req: {
    method?: string;
    body?: {
      questionPaperFiles?: IncomingFile[];
      studentSubmission?: {
        id: string;
        studentName: string;
        files: IncomingFile[];
      };
      rubric?: ParsedRubricInput;
      options?: { strictness?: GradingStrictness; teacherNotes?: string };
    };
  },
  res: { status: (code: number) => { json: (body: unknown) => void } },
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const result = await gradeStudentSubmission(req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
}
