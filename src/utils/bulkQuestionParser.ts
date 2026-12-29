import { sanitizeVideoSolutionUrl } from '../firebase/videoSolutionService';
import { sanitizeQuestionImageUrl } from './banners';

export interface ParsedBulkQuestion {
  questionText: string;
  questionType: 'single' | 'numerical';
  options: { id: string; text: string }[];
  correctAnswerText: string;
  explanation: string;
  imageUrl: string;
  videoSolutionUrl: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  shift?: string;
  year?: number;
}

/**
 * Shared parser for bulk DPP / Chapter Practice / PYQ uploads.
 * Supports:
 * - Pipe format with year:    year|shift|question|A|B|C|D|correct|explanation|videoUrl
 * - Pipe format without year: question|A|B|C|D|correct|explanation|videoUrl
 * - JSON Array of question objects
 */
export function parseBulkQuestionsInput(
  rawText: string,
  mode: 'pipe' | 'json',
  defaultYear?: number
): { items: ParsedBulkQuestion[]; error?: string } {
  const raw = (rawText || '').trim();
  if (!raw) return { items: [] };

  if (mode === 'json') {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return { items: [], error: 'JSON must be an array of question objects.' };
      }
      const items: ParsedBulkQuestion[] = parsed
        .map((row: Record<string, unknown>) => {
          const qType: 'single' | 'numerical' =
            row.questionType === 'numerical' ? 'numerical' : 'single';
          const rawOpts = Array.isArray(row.options) ? row.options : [];
          const options =
            qType === 'single'
              ? rawOpts
                  .map((o, idx) => {
                    if (typeof o === 'string') {
                      return { id: String.fromCharCode(97 + idx), text: o.trim() };
                    }
                    if (o && typeof o === 'object') {
                      const obj = o as Record<string, unknown>;
                      return {
                        id: String(obj.id || String.fromCharCode(97 + idx)).trim().toLowerCase(),
                        text: String(obj.text || '').trim(),
                      };
                    }
                    return null;
                  })
                  .filter((o): o is { id: string; text: string } => Boolean(o && o.text))
              : [];
          const diffRaw = String(row.difficulty || 'Moderate');
          const difficulty: 'Easy' | 'Moderate' | 'Hard' =
            diffRaw === 'Easy' || diffRaw === 'Hard' ? diffRaw : 'Moderate';
          const yr = Number(row.year) || defaultYear;
          return {
            questionText: String(row.questionText || row.question || '').trim(),
            questionType: qType,
            options,
            correctAnswerText: String(
              row.correctAnswerText || row.correctAnswer || row.answer || ''
            ).trim(),
            explanation: String(row.explanation || '').trim(),
            imageUrl: sanitizeQuestionImageUrl(
              String(row.imageUrl || row.image || '').trim()
            ),
            videoSolutionUrl: sanitizeVideoSolutionUrl(
              String(row.videoSolutionUrl || row.videoUrl || '').trim()
            ),
            difficulty,
            shift: String(row.shift || '').trim() || undefined,
            year: yr && yr >= 1990 && yr <= 2035 ? Math.round(yr) : undefined,
          };
        })
        .filter(it => it.questionText.length >= 2 && it.correctAnswerText.length >= 1);
      return { items };
    } catch (e) {
      return { items: [], error: e instanceof Error ? e.message : 'Invalid JSON syntax.' };
    }
  }

  const lines = raw
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  const items: ParsedBulkQuestion[] = [];
  lines.forEach(line => {
    const parts = line.split('|').map(p => p.trim());
    if (parts.length < 3) return;
    const maybeYear = parseInt(parts[0], 10);
    const hasYear = Number.isFinite(maybeYear) && maybeYear >= 1990 && maybeYear <= 2035;
    if (hasYear && parts.length >= 8) {
      const [, shift, questionText, a, b, c, d, correct, explanation = '', videoUrl = '', imageUrl = ''] = parts;
      const options = [
        { id: 'a', text: a },
        { id: 'b', text: b },
        { id: 'c', text: c },
        { id: 'd', text: d },
      ].filter(o => o.text);
      if (questionText && correct) {
        items.push({
          questionText,
          questionType: options.length >= 2 ? 'single' : 'numerical',
          options,
          correctAnswerText: options.length >= 2 ? correct.toLowerCase() : correct,
          explanation,
          imageUrl: sanitizeQuestionImageUrl(imageUrl),
          videoSolutionUrl: sanitizeVideoSolutionUrl(videoUrl),
          difficulty: 'Moderate',
          shift: shift || undefined,
          year: maybeYear,
        });
      }
    } else if (parts.length >= 6) {
      const [questionText, a, b, c, d, correct, explanation = '', videoUrl = '', imageUrl = ''] = parts;
      const options = [
        { id: 'a', text: a },
        { id: 'b', text: b },
        { id: 'c', text: c },
        { id: 'd', text: d },
      ].filter(o => o.text);
      if (questionText && correct) {
        items.push({
          questionText,
          questionType: options.length >= 2 ? 'single' : 'numerical',
          options,
          correctAnswerText: options.length >= 2 ? correct.toLowerCase() : correct,
          explanation,
          imageUrl: sanitizeQuestionImageUrl(imageUrl),
          videoSolutionUrl: sanitizeVideoSolutionUrl(videoUrl),
          difficulty: 'Moderate',
          year: defaultYear,
        });
      }
    }
  });
  return { items };
}
