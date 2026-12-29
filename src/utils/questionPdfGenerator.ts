import { jsPDF } from 'jspdf';
import { PyqQuestion } from '../types';
import { EXAMS_LIST } from '../data/mockData';
import { getQuestionDisplayCode } from './identifiers';
import { isUploadedVideoRef } from '../firebase/videoSolutionService';

export interface GeneratedQuestionPdf {
  blob: Blob;
  url: string;
  fileName: string;
  questionCount: number;
}

export interface QuestionPdfOptions {
  title: string;
  subject?: string;
  chapter?: string;
  year?: number;
  setKind?: 'pyq' | 'dpp' | 'mixed';
  examShortName?: string;
  questions: PyqQuestion[];
}

/** Draws a subtle diagonal PrepVault logo watermark PNG using offscreen HTML Canvas */
function createPrepVaultWatermarkDataUrl(): string | null {
  try {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((-32 * Math.PI) / 180);

    // Subtle geometric PrepVault shield/vault emblem
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#0F172A';
    ctx.fillStyle = '#059669';
    ctx.lineWidth = 10;

    // Rounded square emblem centered above wordmark
    const boxSize = 116;
    const boxX = -boxSize / 2;
    const boxY = -148;
    const r = 24;
    ctx.beginPath();
    ctx.moveTo(boxX + r, boxY);
    ctx.lineTo(boxX + boxSize - r, boxY);
    ctx.quadraticCurveTo(boxX + boxSize, boxY, boxX + boxSize, boxY + r);
    ctx.lineTo(boxX + boxSize, boxY + boxSize - r);
    ctx.quadraticCurveTo(boxX + boxSize, boxY + boxSize, boxX + boxSize - r, boxY + boxSize);
    ctx.lineTo(boxX + r, boxY + boxSize);
    ctx.quadraticCurveTo(boxX, boxY + boxSize, boxX, boxY + boxSize - r);
    ctx.lineTo(boxX, boxY + r);
    ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner stylized "PV" vault chevron/mark
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PV', 0, boxY + boxSize / 2 + 2);

    // Wordmark
    ctx.globalAlpha = 0.085;
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 74px sans-serif';
    ctx.fillText('PrepVault', 0, 26);

    ctx.globalAlpha = 0.065;
    ctx.fillStyle = '#059669';
    ctx.font = '700 22px sans-serif';
    ctx.fillText('PRACTICE  •  LEARN  •  EXCEL', 0, 74);

    // Thin repeating edge stamps for tamper resistance
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 24px sans-serif';
    ctx.fillText('PREPVAULT', -210, -210);
    ctx.fillText('PREPVAULT', 210, 210);

    ctx.restore();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Sanitizes characters outside standard WinAnsi range so jsPDF Helvetica never garbles symbols */
function cleanPdfText(input: string): string {
  return (input || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/·/g, ' - ')
    .replace(/•/g, '*')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/±/g, '+/-')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/∞/g, 'infinity')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta')
    .replace(/α/g, 'alpha')
    .replace(/β/g, 'beta')
    .replace(/γ/g, 'gamma')
    .replace(/Δ/g, 'Delta')
    .replace(/λ/g, 'lambda')
    .replace(/μ/g, 'mu')
    .replace(/Ω/g, 'Ohm')
    .replace(/°/g, ' deg ')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

function makeSafeFileName(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'prepvault-practice'}.pdf`;
}

/**
 * Generates a print-ready A4 Practice PDF directly from PYQ/DPP questions:
 * - Diagonal PrepVault logo watermark on EVERY page
 * - Unique Question ID (EXAM-SUBJ-CLASS-SRNO) on every question
 * - Answer Key grid + full Explanations + clickable Video Solution links at the end
 */
export function generateQuestionPracticePdf(opts: QuestionPdfOptions): GeneratedQuestionPdf {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 16;

  const watermarkDataUrl = createPrepVaultWatermarkDataUrl();

  const stampWatermarkOnCurrentPage = () => {
    if (!watermarkDataUrl) return;
    const wmSize = 155;
    const x = (pageWidth - wmSize) / 2;
    const y = (pageHeight - wmSize) / 2;
    doc.addImage(watermarkDataUrl, 'PNG', x, y, wmSize, wmSize, 'pv_wm', 'FAST');
  };

  const addNewPage = () => {
    doc.addPage();
    stampWatermarkOnCurrentPage();
  };

  const ensureSpace = (neededMm: number, currentY: number): number => {
    if (currentY + neededMm > bottomLimit) {
      addNewPage();
      return 18;
    }
    return currentY;
  };

  // Page 1 watermark
  stampWatermarkOnCurrentPage();

  const firstQ = opts.questions[0];
  const examName =
    opts.examShortName ||
    (firstQ ? EXAMS_LIST.find(e => e.id === firstQ.examId)?.shortName || firstQ.examId.toUpperCase() : 'PREPVAULT');

  const inferredKind =
    opts.setKind ||
    (opts.questions.every(q => q.setKind === 'dpp')
      ? 'dpp'
      : opts.questions.every(q => q.setKind !== 'dpp')
      ? 'pyq'
      : 'mixed');
  const kindLabel =
    inferredKind === 'dpp' ? 'DPP PRACTICE SHEET' : inferredKind === 'pyq' ? 'PYQ PRACTICE SHEET' : 'PYQ & DPP SHEET';

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.roundedRect(marginX, 12, contentWidth, 24, 3, 3, 'F');
  doc.setFillColor(5, 150, 105); // Emerald 600 accent strip
  doc.rect(marginX, 12, 3, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PrepVault', marginX + 7, 21);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(110, 231, 183);
  doc.text(kindLabel, pageWidth - marginX - 4, 20, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text(cleanPdfText(opts.title).slice(0, 72), marginX + 7, 28);

  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  doc.text(`${opts.questions.length} Questions  |  ${dateStr}`, pageWidth - marginX - 4, 28, { align: 'right' });

  // Meta bar
  let y = 42;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y - 4, contentWidth, 9, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const metaParts = [
    `Exam: ${examName}`,
    opts.subject ? `Subject: ${opts.subject}` : '',
    opts.chapter ? `Chapter: ${opts.chapter}` : '',
    opts.year ? `Year: ${opts.year}` : '',
  ].filter(Boolean);
  doc.text(cleanPdfText(metaParts.join('   |   ')), marginX + 3, y + 1.5);

  y += 10;

  // Section 1 Heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('SECTION A: PRACTICE QUESTIONS', marginX, y);
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.5);
  doc.line(marginX, y + 1.6, marginX + 62, y + 1.6);
  y += 7;

  // Precompute display codes once so Questions and Answer Key stay 100% matched
  const indexedQuestions = opts.questions.map((q, idx) => ({
    q,
    num: idx + 1,
    code: getQuestionDisplayCode(q, idx + 1),
  }));

  // Render every question
  indexedQuestions.forEach(({ q, num, code }) => {
    const cleanQ = cleanPdfText(q.questionText);
    const qLines = doc.splitTextToSize(cleanQ, contentWidth - 4);
    const optHeight =
      q.questionType === 'single' && q.options && q.options.length > 0
        ? q.options.reduce((sum, opt) => {
            const lines = doc.splitTextToSize(cleanPdfText(`(${opt.id.toUpperCase()}) ${opt.text}`), contentWidth - 10);
            return sum + lines.length * 4.4 + 1;
          }, 0) + 2
        : 9;
    const blockEstimate = 10 + qLines.length * 4.7 + optHeight + 5;
    y = ensureSpace(Math.min(blockEstimate, 70), y);

    // Top row: Q number + Unique ID badge + small meta
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${num}.`, marginX, y);

    // Unique Question ID badge
    const idLabel = code;
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    const badgeW = doc.getTextWidth(idLabel) + 4;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX + 10, y - 3.3, badgeW, 4.6, 1, 1, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.text(idLabel, marginX + 12, y);

    const tagText = cleanPdfText(
      [
        q.setKind === 'dpp' ? 'DPP' : 'PYQ',
        q.year,
        q.shift || '',
        q.difficulty,
      ]
        .filter(Boolean)
        .join(' - ')
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(tagText, pageWidth - marginX, y, { align: 'right' });

    y += 5.2;

    // Question text
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    qLines.forEach((line: string) => {
      y = ensureSpace(5.5, y);
      doc.text(line, marginX + 2, y);
      y += 4.6;
    });

    y += 1.2;

    // Options or Numerical blank
    if (q.questionType === 'single' && q.options && q.options.length > 0) {
      doc.setFontSize(8.8);
      q.options.forEach(opt => {
        const optText = cleanPdfText(`(${opt.id.toUpperCase()})  ${opt.text}`);
        const optLines = doc.splitTextToSize(optText, contentWidth - 8);
        y = ensureSpace(optLines.length * 4.4 + 1, y);
        doc.setTextColor(51, 65, 85);
        optLines.forEach((ol: string) => {
          doc.text(ol, marginX + 5, y);
          y += 4.3;
        });
        y += 0.6;
      });
    } else {
      y = ensureSpace(7, y);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Numerical Answer: ______________________', marginX + 5, y + 1);
      y += 6.5;
    }

    // Subtle divider between questions
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 1.5, pageWidth - marginX, y + 1.5);
    y += 6;
  });

  // Section 2: Answer Key, Explanations & Video Solutions (Always starts on a fresh page)
  addNewPage();
  y = 18;

  doc.setFillColor(236, 253, 245); // Emerald 50
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(marginX, y - 5, contentWidth, 12, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text('SECTION B: ANSWER KEY, EXPLANATIONS & VIDEO SOLUTIONS', marginX + 4, y + 2.5);
  y += 12;

  // Compact Quick Answer Key Table (4 columns per row)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const cols = 4;
  const colW = contentWidth / cols;
  for (let i = 0; i < indexedQuestions.length; i += cols) {
    y = ensureSpace(7, y);
    const slice = indexedQuestions.slice(i, i + cols);
    slice.forEach((item, cIdx) => {
      const cx = marginX + cIdx * colW;
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(255, 255, 255);
      doc.rect(cx, y - 3.5, colW, 6.5, 'FD');
      doc.setTextColor(71, 85, 105);
      doc.text(`Q${item.num}: `, cx + 2, y + 0.8);
      doc.setTextColor(5, 150, 105);
      const ansShort = cleanPdfText(item.q.correctAnswerText).toUpperCase().slice(0, 12);
      doc.text(ansShort, cx + 12, y + 0.8);
    });
    y += 6.5;
  }

  y += 7;

  // Detailed Solutions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('DETAILED SOLUTIONS', marginX, y);
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(0.45);
  doc.line(marginX, y + 1.5, marginX + 40, y + 1.5);
  y += 7;

  indexedQuestions.forEach(({ q, num, code }) => {
    const cleanExp = cleanPdfText(q.explanation || 'No text explanation provided for this question.');
    const expLines = doc.splitTextToSize(cleanExp, contentWidth - 6);
    const hasVideo = Boolean(q.videoSolutionUrl && q.videoSolutionUrl.trim());
    const blockEst = 11 + expLines.length * 4.3 + (hasVideo ? 6 : 0) + 4;
    y = ensureSpace(Math.min(blockEst, 65), y);

    // Header line: Q# + Unique ID + Correct Answer
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${num}`, marginX, y);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`[${code}]`, marginX + 9, y);

    const ansText = cleanPdfText(
      `Correct Answer: ${q.questionType === 'single' ? q.correctAnswerText.toUpperCase() : q.correctAnswerText}`
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(5, 150, 105);
    doc.text(ansText, pageWidth - marginX, y, { align: 'right' });
    y += 5;

    // Text explanation
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(30, 41, 59);
    expLines.forEach((line: string) => {
      y = ensureSpace(5, y);
      doc.text(line, marginX + 3, y);
      y += 4.3;
    });

    // Video solution link or Quiz Mode note
    if (hasVideo && q.videoSolutionUrl) {
      y = ensureSpace(6, y);
      const rawUrl = q.videoSolutionUrl.trim();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      if (isUploadedVideoRef(rawUrl)) {
        doc.setTextColor(67, 56, 202);
        doc.text('Video Solution: Watch uploaded clip inside PrepVault Quiz Mode.', marginX + 3, y + 1);
      } else if (/^https?:\/\//i.test(rawUrl)) {
        doc.setTextColor(37, 99, 235);
        const label = `Video Solution Link: ${rawUrl.slice(0, 68)}${rawUrl.length > 68 ? '...' : ''}`;
        doc.textWithLink(label, marginX + 3, y + 1, { url: rawUrl });
      }
      y += 5;
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 1.5, pageWidth - marginX, y + 1.5);
    y += 6;
  });

  // Stamp footer + page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text('PrepVault  -  Auto-Generated Practice Sheet with Answers & Solutions', marginX, pageHeight - 7);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const fileName = makeSafeFileName(`${opts.title}-${inferredKind}`);
  return { blob, url, fileName, questionCount: opts.questions.length };
}
