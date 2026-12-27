import { GoogleGenAI } from '@google/genai';

export interface ParsePdfRequestBody {
  pdfBase64: string;
  mimeType?: string;
  examId?: string;
  defaultPositiveMarks?: number;
  defaultNegativeMarks?: number;
  maxQuestions?: number;
}

export interface ExtractedQuestion {
  questionNumber: number;
  questionText: string;
  questionType: 'single' | 'multiple' | 'numerical';
  options: { id: string; text: string }[];
  correctAnswerText: string;
  numericalTolerance?: number;
  explanation: string;
  marks: number;
  negativeMarks: number;
  subject: 'physics' | 'chemistry' | 'mathematics' | 'biology' | 'english' | 'reasoning' | 'general-awareness';
  topic: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
}

export interface ParsedTestResult {
  suggestedTitle: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  durationMinutes: number;
  instructions: string[];
  questions: ExtractedQuestion[];
}

export class PdfParseApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'PdfParseApiError';
    this.statusCode = statusCode;
  }
}

export function isPdfParseApiError(err: unknown): err is PdfParseApiError {
  return err instanceof PdfParseApiError;
}

const VALID_SUBJECTS = new Set([
  'physics',
  'chemistry',
  'mathematics',
  'biology',
  'english',
  'reasoning',
  'general-awareness',
]);

const VALID_TYPES = new Set(['single', 'multiple', 'numerical']);
const VALID_DIFFICULTIES = new Set(['Easy', 'Moderate', 'Hard']);

// ~12 MB PDF encoded in base64 is ~16.5M chars
const MAX_BASE64_LENGTH = 17_000_000;
const REQUEST_TIMEOUT_MS = 110_000;
const MAX_TRANSIENT_RETRIES = 2;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new PdfParseApiError(
      'GEMINI_API_KEY is not configured on the server. Please add or select your API key in Settings > Secrets.',
      500
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: REQUEST_TIMEOUT_MS,
    },
  });
}

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const candidate = err as { status?: unknown; statusCode?: unknown; code?: unknown; response?: { status?: unknown } };
  if (typeof candidate.status === 'number') return candidate.status;
  if (typeof candidate.statusCode === 'number') return candidate.statusCode;
  if (typeof candidate.response?.status === 'number') return candidate.response.status;
  return undefined;
}

function isTransientError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 500 || status === 502 || status === 503 || status === 504) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|network error|temporarily unavailable/i.test(msg);
}

function mapGeminiError(err: unknown): PdfParseApiError {
  if (err instanceof PdfParseApiError) return err;

  const status = getErrorStatus(err);
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown error');

  if (/API_KEY_INVALID|API key not valid|invalid api key/i.test(rawMessage)) {
    return new PdfParseApiError(
      'The configured Gemini API key appears invalid. Please verify it in Settings > Secrets.',
      400
    );
  }

  if (status === 403 || /PERMISSION_DENIED|forbidden|caller does not have permission/i.test(rawMessage)) {
    return new PdfParseApiError(
      'Permission denied by the Gemini API. Please check your API key in Settings > Secrets.',
      403
    );
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit|too many requests/i.test(rawMessage)) {
    return new PdfParseApiError(
      'Gemini API quota or rate limit reached. Please wait a moment and retry, or select a billing-enabled API key in Settings > Secrets.',
      429
    );
  }

  if (status === 404 || /NOT_FOUND|model .* not found|is not found/i.test(rawMessage)) {
    return new PdfParseApiError(
      'The Gemini PDF extraction model could not be reached (404). Please try again shortly.',
      502
    );
  }

  if (/DEADLINE_EXCEEDED|timeout|timed out|AbortError|aborted/i.test(rawMessage) || status === 504) {
    return new PdfParseApiError(
      'The PDF took too long to analyze. Try uploading a smaller PDF with fewer pages.',
      504
    );
  }

  if (status === 413 || /payload too large|request entity too large|exceeds .* limit/i.test(rawMessage)) {
    return new PdfParseApiError(
      'PDF file is too large for processing. Please upload a PDF under 12 MB.',
      413
    );
  }

  if (status === 400 || /INVALID_ARGUMENT/i.test(rawMessage)) {
    if (/password|encrypt|corrupt|unable to process|no pages|document/i.test(rawMessage)) {
      return new PdfParseApiError(
        'Could not read this PDF. Make sure it is not password-protected or corrupted, then try again.',
        400
      );
    }
    return new PdfParseApiError(
      'The PDF request was rejected by the Gemini API. Please verify the file is a valid PDF and try again.',
      400
    );
  }

  if (status === 503 || status === 502 || /UNAVAILABLE|overloaded|high demand/i.test(rawMessage)) {
    return new PdfParseApiError(
      'The Gemini service is temporarily busy. Please try again in a few moments.',
      503
    );
  }

  if (status === 500 || /INTERNAL/i.test(rawMessage)) {
    return new PdfParseApiError(
      'The Gemini service encountered an internal error. Please try again shortly.',
      502
    );
  }

  return new PdfParseApiError(
    `Failed to analyze PDF with Gemini API: ${rawMessage.slice(0, 220)}`,
    502
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (!Array.isArray(interaction.steps)) return '';
  const parts: string[] = [];
  for (const step of interaction.steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join('\n').trim();
}

export async function parseTestPdfWithGemini(body: ParsePdfRequestBody): Promise<ParsedTestResult> {
  if (!body || typeof body.pdfBase64 !== 'string' || body.pdfBase64.trim().length < 100) {
    throw new PdfParseApiError('Please upload a valid non-empty PDF file.', 400);
  }

  const mimeType = (body.mimeType || 'application/pdf').trim().toLowerCase();
  if (mimeType !== 'application/pdf') {
    throw new PdfParseApiError('Only PDF files (application/pdf) are supported.', 400);
  }

  const withoutPrefix = body.pdfBase64.includes(',')
    ? body.pdfBase64.slice(body.pdfBase64.indexOf(',') + 1)
    : body.pdfBase64;
  const cleanBase64 = withoutPrefix.replace(/\s+/g, '');

  if (cleanBase64.length < 100) {
    throw new PdfParseApiError('Please upload a valid non-empty PDF file.', 400);
  }

  if (cleanBase64.length > MAX_BASE64_LENGTH) {
    throw new PdfParseApiError('PDF file is too large. Please upload a PDF under 12 MB.', 413);
  }

  // Verify decoded header starts with %PDF to catch renamed non-PDF files early
  const headerSlice = Buffer.from(cleanBase64.slice(0, 16), 'base64').toString('ascii');
  if (!headerSlice.startsWith('%PDF')) {
    throw new PdfParseApiError('The selected file is not a valid PDF document.', 400);
  }

  const examId = (body.examId || 'jee-main').trim();
  const posMarks = Number.isFinite(Number(body.defaultPositiveMarks)) ? Math.max(0, Math.min(20, Number(body.defaultPositiveMarks))) : 4;
  const negMarks = Number.isFinite(Number(body.defaultNegativeMarks)) ? Math.max(0, Math.min(10, Number(body.defaultNegativeMarks))) : 1;
  const maxQ = Number.isFinite(Number(body.maxQuestions)) ? Math.max(1, Math.min(100, Number(body.maxQuestions))) : 50;

  const ai = getGeminiClient();

  const prompt = `Extract all exam questions (up to ${maxQ} questions) from this uploaded PDF question paper for exam "${examId}".
Rules:
- Preserve exact mathematical expressions, units, and wording cleanly in plain text / Unicode.
- Identify questionType: "single" (one correct option), "multiple" (more than one correct option), or "numerical" (numeric/integer answer).
- For MCQ questions, extract options with lowercase ids "a", "b", "c", "d" (up to 6).
- For numerical questions, leave options as an empty array [].
- Extract correctAnswerText: lowercase option id (e.g. "a"), comma-separated ids for multiple (e.g. "a,c"), or numeric string for numerical. If the answer key is not explicitly provided in the PDF, solve carefully and provide the best verified answer, noting it clearly in explanation.
- Set default marks=${posMarks} and negativeMarks=${negMarks} unless explicitly specified per question in the PDF.
- Provide concise step-by-step explanation for every question.
- Assign the closest subject from: physics, chemistry, mathematics, biology, english, reasoning, general-awareness.
- Assign a concise chapter/topic name (2-5 words) and difficulty ("Easy", "Moderate", or "Hard").
- Suggest a clean test title based on the PDF header and realistic durationMinutes.`;

  const requestParams = {
    model: 'gemini-helium',
    input: [
      {
        type: 'document' as const,
        mime_type: 'application/pdf',
        data: cleanBase64,
      },
      {
        type: 'text' as const,
        text: prompt,
      },
    ],
    system_instruction:
      'You are an expert competitive-exam question paper parser. Convert uploaded exam PDFs accurately into structured JSON mock test data. Output strictly valid JSON matching the schema.',
    generation_config: {
      thinking_level: 'medium' as const,
    },
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          suggestedTitle: { type: 'string' },
          difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Hard'] },
          durationMinutes: { type: 'integer' },
          instructions: {
            type: 'array',
            items: { type: 'string' },
          },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionNumber: { type: 'integer' },
                questionText: { type: 'string' },
                questionType: { type: 'string', enum: ['single', 'multiple', 'numerical'] },
                options: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      text: { type: 'string' },
                    },
                    required: ['id', 'text'],
                  },
                },
                correctAnswerText: { type: 'string' },
                numericalTolerance: { type: 'number' },
                explanation: { type: 'string' },
                marks: { type: 'number' },
                negativeMarks: { type: 'number' },
                subject: {
                  type: 'string',
                  enum: [
                    'physics',
                    'chemistry',
                    'mathematics',
                    'biology',
                    'english',
                    'reasoning',
                    'general-awareness',
                  ],
                },
                topic: { type: 'string' },
                difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Hard'] },
              },
              required: [
                'questionNumber',
                'questionText',
                'questionType',
                'options',
                'correctAnswerText',
                'explanation',
                'marks',
                'negativeMarks',
                'subject',
                'topic',
                'difficulty',
              ],
            },
          },
        },
        required: ['suggestedTitle', 'difficulty', 'durationMinutes', 'instructions', 'questions'],
      },
    },
    store: false,
  };

  let interaction: Awaited<ReturnType<typeof ai.interactions.create>>;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
    try {
      interaction = await ai.interactions.create(requestParams);
      lastErr = undefined;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_TRANSIENT_RETRIES && isTransientError(err)) {
        await sleep(1000 * Math.pow(2, attempt));
        continue;
      }
      throw mapGeminiError(err);
    }
  }
  if (lastErr !== undefined) {
    throw mapGeminiError(lastErr);
  }

  const rawText = extractInteractionText(interaction! as {
    output_text?: string;
    steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  });
  if (!rawText) {
    throw new PdfParseApiError(
      'Could not extract questions from this PDF. Please verify the PDF has readable text or clear scans.',
      422
    );
  }

  let parsed: Partial<ParsedTestResult>;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch {
    throw new PdfParseApiError(
      'Received malformed extraction output from Gemini. Please try again with a clearer or shorter PDF.',
      502
    );
  }

  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
  if (rawQuestions.length === 0) {
    throw new PdfParseApiError('No questions were detected inside the uploaded PDF.', 422);
  }

  const questions: ExtractedQuestion[] = rawQuestions.slice(0, maxQ).map((q, idx) => {
    const qType = VALID_TYPES.has(String(q.questionType)) ? (q.questionType as ExtractedQuestion['questionType']) : 'single';
    const subject = VALID_SUBJECTS.has(String(q.subject)) ? (q.subject as ExtractedQuestion['subject']) : 'general-awareness';
    const difficulty = VALID_DIFFICULTIES.has(String(q.difficulty)) ? (q.difficulty as ExtractedQuestion['difficulty']) : 'Moderate';
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const options =
      qType === 'numerical'
        ? []
        : rawOpts
            .map((o, oIdx) => ({
              id: String(o?.id || ['a', 'b', 'c', 'd', 'e', 'f'][oIdx] || `o${oIdx}`).trim().toLowerCase().slice(0, 16),
              text: String(o?.text || '').trim().slice(0, 500),
            }))
            .filter(o => o.id && o.text)
            .slice(0, 6);

    const marksVal = Number.isFinite(Number(q.marks)) ? Math.max(0, Math.min(20, Number(q.marks))) : posMarks;
    const negVal = Number.isFinite(Number(q.negativeMarks)) ? Math.max(0, Math.min(10, Number(q.negativeMarks))) : negMarks;

    const rawCorrect = String(q.correctAnswerText || (qType === 'numerical' ? '0' : 'a')).trim();
    const normalizedCorrect =
      qType === 'numerical'
        ? rawCorrect.slice(0, 200)
        : rawCorrect
            .toLowerCase()
            .replace(/\boption\s*/g, '')
            .replace(/[()]/g, '')
            .split(/[,\s/]+/)
            .map(s => s.trim())
            .filter(Boolean)
            .join(',')
            .slice(0, 200) || 'a';

    return {
      questionNumber: Number.isFinite(Number(q.questionNumber)) && Number(q.questionNumber) > 0 ? Math.floor(Number(q.questionNumber)) : idx + 1,
      questionText: String(q.questionText || '').trim().slice(0, 2000),
      questionType: qType,
      options,
      correctAnswerText: normalizedCorrect,
      numericalTolerance:
        qType === 'numerical' && Number.isFinite(Number(q.numericalTolerance))
          ? Math.max(0, Math.min(100, Number(q.numericalTolerance)))
          : qType === 'numerical'
          ? 0.1
          : undefined,
      explanation: String(q.explanation || '').trim().slice(0, 2000),
      marks: marksVal,
      negativeMarks: negVal,
      subject,
      topic: String(q.topic || 'General').trim().slice(0, 120) || 'General',
      difficulty,
    };
  }).filter(q => q.questionText.length >= 2);

  if (questions.length === 0) {
    throw new PdfParseApiError('Could not parse valid question text from the PDF.', 422);
  }

  return {
    suggestedTitle: String(parsed.suggestedTitle || 'Imported PDF Mock Test').trim().slice(0, 160),
    difficulty: VALID_DIFFICULTIES.has(String(parsed.difficulty)) ? (parsed.difficulty as ParsedTestResult['difficulty']) : 'Moderate',
    durationMinutes:
      Number.isFinite(Number(parsed.durationMinutes)) && Number(parsed.durationMinutes) >= 5
        ? Math.min(360, Math.round(Number(parsed.durationMinutes)))
        : Math.max(15, questions.length * 2),
    instructions: (Array.isArray(parsed.instructions) && parsed.instructions.length > 0
      ? parsed.instructions
      : [
          `Total duration is ${Math.max(15, questions.length * 2)} minutes.`,
          `Correct answers award +${posMarks} marks.`,
          `Incorrect MCQ answers deduct -${negMarks} marks.`,
        ]
    )
      .map(s => String(s).trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 15),
    questions,
  };
}
