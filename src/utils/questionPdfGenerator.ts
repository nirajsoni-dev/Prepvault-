import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { PyqQuestion } from '../types';
import { EXAMS_LIST } from '../data/mockData';
import { getQuestionDisplayCode } from './identifiers';
import { isUploadedVideoRef } from '../firebase/videoSolutionService';
import { extractUploadedMediaId } from './banners';
import { fetchUploadedMediaDataUrl } from '../firebase/mediaService';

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

/** Draws a subtle circular PrepVault logo watermark PNG matching clean exam sheet styling */
function createPrepVaultWatermarkDataUrl(): string | null {
  try {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 760;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    // Outer circular ring (soft translucent grey-slate like classic DPP watermarks)
    ctx.save();
    ctx.globalAlpha = 0.085;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(cx, cy, 290, 0, Math.PI * 2);
    ctx.stroke();

    // Inner subtle accent arc
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 255, 0, Math.PI * 2);
    ctx.stroke();

    // Large centered PV monogram
    ctx.globalAlpha = 0.085;
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 220px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PV', cx, cy - 28);

    // Clean PrepVault wordmark below monogram
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = '#059669';
    ctx.font = '800 66px sans-serif';
    ctx.fillText('PrepVault', cx, cy + 128);

    ctx.restore();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Generates a real scannable QR code PNG data URL for any HTTP(S) video solution link */
async function createVideoQrDataUrl(url: string): Promise<string | null> {
  try {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    return await QRCode.toDataURL(url, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    });
  } catch {
    return null;
  }
}

interface PdfImageEntry {
  dataUrl: string;
  aspectRatio: number; // width / height
}

/** Resolves a question imageUrl (media://<id> or HTTP(S) URL) into a PNG data URL + aspect ratio for jsPDF */
async function resolvePdfQuestionImage(rawUrl: string): Promise<PdfImageEntry | null> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let src = trimmed;
  const mediaId = extractUploadedMediaId(trimmed);
  if (mediaId) {
    const resolved = await fetchUploadedMediaDataUrl(mediaId);
    if (!resolved) return null;
    src = resolved;
  } else if (!/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  return new Promise(resolve => {
    try {
      const img = new Image();
      if (!src.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) {
            resolve(null);
            return;
          }
          const canvas = document.createElement('canvas');
          const maxSide = 900;
          const scale = Math.min(1, maxSide / Math.max(w, h));
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            aspectRatio: w / h,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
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
 * Generates an exact 2-column exam/DPP practice PDF directly from questions:
 * - Page 1..N: Centered title banner + Subject + 2-column Questions with vertical divider & 2x2 options
 * - Dedicated Answer Key page: 2-column Q# -> Answer list with vertical divider
 * - Dedicated Hints & Solutions pages: 2-column Text Solution + scannable QR code Video Solution
 * - Circular PrepVault logo watermark behind EVERY page
 */
export async function generateQuestionPracticePdf(opts: QuestionPdfOptions): Promise<GeneratedQuestionPdf> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 9;
  const contentWidth = pageWidth - marginX * 2; // 192mm
  const colGap = 8;
  const colWidth = (contentWidth - colGap) / 2; // 92mm
  const leftColX = marginX;
  const rightColX = marginX + colWidth + colGap;
  const dividerX = marginX + colWidth + colGap / 2; // 105mm (exact page center)
  const footerLineY = pageHeight - 13;
  const contentBottomY = pageHeight - 17;

  const watermarkDataUrl = createPrepVaultWatermarkDataUrl();

  // Precompute QR codes in parallel for all unique HTTPS video solution URLs (capped sensibly for speed)
  const uniqueUrls = Array.from(
    new Set(
      opts.questions
        .map(q => (q.videoSolutionUrl || '').trim())
        .filter(u => /^https?:\/\//i.test(u))
    )
  ).slice(0, 80);

  const qrMap = new Map<string, string>();
  await Promise.all(
    uniqueUrls.map(async url => {
      const dataUrl = await createVideoQrDataUrl(url);
      if (dataUrl) qrMap.set(url, dataUrl);
    })
  );

  // Preload question diagrams (supports media:// gallery uploads & CORS-enabled HTTPS images)
  const uniqueImgUrls = Array.from(
    new Set(opts.questions.map(q => (q.imageUrl || '').trim()).filter(Boolean))
  ).slice(0, 80);

  const imgMap = new Map<string, PdfImageEntry>();
  await Promise.all(
    uniqueImgUrls.map(async url => {
      const entry = await resolvePdfQuestionImage(url);
      if (entry) imgMap.set(url, entry);
    })
  );

  const inferredKind =
    opts.setKind ||
    (opts.questions.every(q => q.setKind === 'dpp')
      ? 'dpp'
      : opts.questions.every(q => q.setKind !== 'dpp')
      ? 'pyq'
      : 'mixed');

  const firstQ = opts.questions[0];
  const examName =
    opts.examShortName ||
    (firstQ ? EXAMS_LIST.find(e => e.id === firstQ.examId)?.shortName || firstQ.examId.toUpperCase() : 'PREPVAULT');

  const subjectLine = cleanPdfText(
    opts.subject || (firstQ?.subject ? firstQ.subject : examName)
  );

  const indexedQuestions = opts.questions.map((q, idx) => ({
    q,
    num: idx + 1,
    code: getQuestionDisplayCode(q, idx + 1),
  }));

  const drawCornerAndWatermark = () => {
    // Small emerald square accent at top-right (matching reference sheet)
    doc.setFillColor(16, 185, 129);
    doc.rect(pageWidth - 11.5, 4.5, 4.2, 4.2, 'F');

    // Centered circular PrepVault watermark behind content
    if (watermarkDataUrl) {
      const wmSize = 132;
      doc.addImage(
        watermarkDataUrl,
        'PNG',
        (pageWidth - wmSize) / 2,
        (pageHeight - wmSize) / 2,
        wmSize,
        wmSize,
        'pv_wm',
        'FAST'
      );
    }
  };

  const drawCenterDivider = (topY: number, bottomY: number) => {
    if (bottomY <= topY + 2) return;
    doc.setDrawColor(180, 170, 165);
    doc.setLineWidth(0.35);
    doc.line(dividerX, topY, dividerX, bottomY);
  };

  const drawSectionBanner = (heading: string, subtitle?: string, borderRgb: [number, number, number] = [5, 150, 105]): number => {
    // Light grey bar with crisp colored bottom border
    doc.setFillColor(220, 223, 227);
    doc.rect(marginX, 11, contentWidth, subtitle ? 11.5 : 10, 'F');
    doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
    doc.setLineWidth(0.65);
    const barBottom = 11 + (subtitle ? 11.5 : 10);
    doc.line(marginX, barBottom, pageWidth - marginX, barBottom);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanPdfText(heading).slice(0, 68), pageWidth / 2, subtitle ? 17.5 : 17.8, {
      align: 'center',
    });

    if (subtitle) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(30, 41, 59);
      doc.text(cleanPdfText(subtitle), pageWidth / 2, 21.1, { align: 'center' });
    }

    return barBottom + 4;
  };

  // Helper to manage 2-column cursor cleanly with centered vertical divider tracking
  let currentCol: 0 | 1 = 0;
  let colTopY = 16;
  let curY = 16;
  let pageMaxY = 16;

  const finalizeColumnDivider = () => {
    if (pageMaxY > colTopY) {
      drawCenterDivider(colTopY, Math.min(pageMaxY + 1, contentBottomY));
    }
  };

  const moveToNextColumnOrPage = (nextPageTopY = 15) => {
    pageMaxY = Math.max(pageMaxY, curY);
    if (currentCol === 0) {
      currentCol = 1;
      curY = colTopY;
    } else {
      finalizeColumnDivider();
      doc.addPage();
      drawCornerAndWatermark();
      currentCol = 0;
      colTopY = nextPageTopY;
      curY = nextPageTopY;
      pageMaxY = nextPageTopY;
    }
  };

  const ensureColumnSpace = (neededMm: number) => {
    if (curY + neededMm > contentBottomY) {
      moveToNextColumnOrPage(15);
    }
  };

  const activeColX = () => (currentCol === 0 ? leftColX : rightColX);

  // =========================================================================
  // PAGES 1..N: QUESTIONS (2-column layout matching reference PDF)
  // =========================================================================
  drawCornerAndWatermark();
  let headerEndY = drawSectionBanner(opts.title);

  // Centered Subject bar under main banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(subjectLine, pageWidth / 2, headerEndY + 2, { align: 'center' });
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(marginX, headerEndY + 4.8, pageWidth - marginX, headerEndY + 4.8);

  colTopY = headerEndY + 9;
  curY = colTopY;
  pageMaxY = colTopY;
  currentCol = 0;

  indexedQuestions.forEach(({ q, num, code }) => {
    const labelW = num >= 100 ? 9.5 : num >= 10 ? 7.8 : 6.2;
    const textW = colWidth - labelW - 1;
    const qLines = doc.splitTextToSize(cleanPdfText(q.questionText), textW);

    const hasExamTag = Boolean(q.shift || (q.setKind !== 'dpp' && q.year));
    const examTagText = hasExamTag
      ? cleanPdfText(
          q.setKind === 'dpp'
            ? `[${q.shift || 'DPP'}]`
            : `[${examName} ${q.year}${q.shift ? `, ${q.shift}` : ''}]`
        )
      : '';

    const options = q.questionType === 'single' && q.options ? q.options : [];
    const maxOptLen = options.reduce((m, o) => Math.max(m, cleanPdfText(o.text).length), 0);
    const useTwoByTwo = options.length >= 2 && options.length <= 4 && maxOptLen <= 18;

    let optionsEstH = 6;
    if (options.length > 0) {
      if (useTwoByTwo) {
        const rows = Math.ceil(options.length / 2);
        optionsEstH = rows * 4.7 + 1.5;
      } else {
        optionsEstH = options.reduce((s, o) => {
          const lines = doc.splitTextToSize(cleanPdfText(`(${o.id.toUpperCase()}) ${o.text}`), textW);
          return s + lines.length * 4.2 + 0.5;
        }, 1.5);
      }
    }

    const rawImg = (q.imageUrl || '').trim();
    const pdfImg = rawImg ? imgMap.get(rawImg) : undefined;
    let imgDrawW = 0;
    let imgDrawH = 0;
    if (pdfImg) {
      const maxImgW = textW - 2;
      const maxImgH = 42;
      imgDrawW = maxImgW;
      imgDrawH = imgDrawW / pdfImg.aspectRatio;
      if (imgDrawH > maxImgH) {
        imgDrawH = maxImgH;
        imgDrawW = imgDrawH * pdfImg.aspectRatio;
      }
    }

    const totalEstH =
      4 +
      qLines.length * 4.25 +
      (pdfImg ? imgDrawH + 3.5 : 0) +
      (hasExamTag ? 4.4 : 0) +
      optionsEstH +
      4.5;
    ensureColumnSpace(Math.min(totalEstH, contentBottomY - colTopY - 2));

    const cx = activeColX();
    const tx = cx + labelW;

    // Bold Question Number (Q1, Q2...)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${num}`, cx, curY);

    // Question body text
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(15, 23, 42);
    qLines.forEach((line: string, li: number) => {
      if (li > 0 && curY + 4.5 > contentBottomY) {
        moveToNextColumnOrPage(15);
      }
      doc.text(line, activeColX() + labelW, curY);
      curY += 4.15;
    });

    // Optional question diagram directly beneath question text
    if (pdfImg && imgDrawW > 0 && imgDrawH > 0) {
      if (curY + imgDrawH + 2.5 > contentBottomY) {
        moveToNextColumnOrPage(15);
      }
      const ix = activeColX() + labelW;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.rect(ix, curY, imgDrawW + 1, imgDrawH + 1);
      doc.addImage(pdfImg.dataUrl, 'PNG', ix + 0.5, curY + 0.5, imgDrawW, imgDrawH, undefined, 'FAST');
      curY += imgDrawH + 3.2;
    }

    // Subtle Unique Question ID + right-aligned [Exam Shift] tag
    const metaRowNeeded = 4.2;
    if (curY + metaRowNeeded > contentBottomY) {
      moveToNextColumnOrPage(15);
    }
    const metaX = activeColX() + labelW;
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(100, 116, 139);
    doc.text(`[${code}]`, metaX, curY + 0.3);

    if (examTagText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(15, 23, 42);
      doc.text(examTagText.slice(0, 34), activeColX() + colWidth - 0.5, curY + 0.3, {
        align: 'right',
      });
    }
    curY += 4.2;

    // Options: 2x2 grid for short options, vertical list for longer options
    if (options.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(30, 41, 59);
      if (useTwoByTwo) {
        const halfW = textW / 2;
        for (let i = 0; i < options.length; i += 2) {
          if (curY + 4.6 > contentBottomY) {
            moveToNextColumnOrPage(15);
          }
          const ox = activeColX() + labelW;
          const o1 = options[i];
          const o2 = options[i + 1];
          doc.text(cleanPdfText(`(${o1.id.toUpperCase()}) ${o1.text}`).slice(0, 26), ox, curY);
          if (o2) {
            doc.text(cleanPdfText(`(${o2.id.toUpperCase()}) ${o2.text}`).slice(0, 26), ox + halfW, curY);
          }
          curY += 4.4;
        }
      } else {
        options.forEach(opt => {
          const oLines = doc.splitTextToSize(cleanPdfText(`(${opt.id.toUpperCase()}) ${opt.text}`), textW);
          if (curY + oLines.length * 4.2 > contentBottomY) {
            moveToNextColumnOrPage(15);
          }
          const ox = activeColX() + labelW;
          oLines.forEach((ol: string) => {
            doc.text(ol, ox, curY);
            curY += 4.1;
          });
          curY += 0.4;
        });
      }
    } else {
      if (curY + 5 > contentBottomY) moveToNextColumnOrPage(15);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text('Numerical Answer: ___________________', tx, curY + 0.5);
      curY += 5;
    }

    curY += 4.2;
    pageMaxY = Math.max(pageMaxY, curY);
  });

  finalizeColumnDivider();

  // =========================================================================
  // DEDICATED ANSWER KEY PAGE (2-column list with vertical divider)
  // =========================================================================
  doc.addPage();
  drawCornerAndWatermark();
  const akStartY = drawSectionBanner('Answer Key', undefined, [37, 99, 235]);
  colTopY = akStartY + 2;
  const rowsPerCol = Math.max(1, Math.ceil(indexedQuestions.length / 2));
  const rowStep = 6.2;
  const maxAkRows = Math.floor((contentBottomY - colTopY) / rowStep);
  let akPageOffset = 0;

  while (akPageOffset < indexedQuestions.length) {
    if (akPageOffset > 0) {
      doc.addPage();
      drawCornerAndWatermark();
      drawSectionBanner('Answer Key (contd.)', undefined, [37, 99, 235]);
    }
    const perHalf = Math.min(rowsPerCol, maxAkRows);
    const leftSlice = indexedQuestions.slice(akPageOffset, akPageOffset + perHalf);
    const rightSlice = indexedQuestions.slice(akPageOffset + perHalf, akPageOffset + perHalf * 2);

    const drawKeyCol = (slice: typeof indexedQuestions, baseX: number) => {
      let ky = colTopY;
      slice.forEach(item => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text(`Q${item.num}`, baseX, ky);

        const ans = cleanPdfText(item.q.correctAnswerText).toUpperCase().slice(0, 18);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text(ans, baseX + 16, ky);

        doc.setFont('courier', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(item.code, baseX + colWidth - 1, ky, { align: 'right' });
        ky += rowStep;
      });
      return ky;
    };

    const endL = drawKeyCol(leftSlice, leftColX);
    const endR = drawKeyCol(rightSlice, rightColX);
    drawCenterDivider(colTopY - 3, Math.max(endL, endR));

    akPageOffset += perHalf * 2;
  }

  // =========================================================================
  // DEDICATED HINTS & SOLUTIONS PAGES (2-column + QR Video Solutions)
  // =========================================================================
  doc.addPage();
  drawCornerAndWatermark();
  const solBannerBottom = drawSectionBanner(
    'Hints & Solutions',
    'Note: scan the QR code or click the link to watch video solution',
    [5, 150, 105]
  );

  colTopY = solBannerBottom + 2;
  curY = colTopY;
  pageMaxY = colTopY;
  currentCol = 0;

  indexedQuestions.forEach(({ q, num, code }) => {
    const labelW = num >= 100 ? 9.5 : num >= 10 ? 7.8 : 6.2;
    const textW = colWidth - labelW - 1;
    const rawExp = (q.explanation || '').trim();
    const expText = cleanPdfText(rawExp || 'Refer to the answer key and video solution below.');
    const expLines = doc.splitTextToSize(expText, textW);

    const rawVideo = (q.videoSolutionUrl || '').trim();
    const hasUploadedVideo = Boolean(rawVideo && isUploadedVideoRef(rawVideo));
    const hasHttpVideo = Boolean(rawVideo && /^https?:\/\//i.test(rawVideo));
    const qrDataUrl = hasHttpVideo ? qrMap.get(rawVideo) : undefined;
    const qrSize = 23;

    const videoBlockH = qrDataUrl ? qrSize + 8 : hasHttpVideo || hasUploadedVideo ? 8 : 0;
    const estH = 5 + expLines.length * 4.0 + videoBlockH + 5;
    ensureColumnSpace(Math.min(estH, contentBottomY - colTopY - 2));

    const sx = activeColX();
    const tx = sx + labelW;

    // Q# + Text Solution: heading + answer tag
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${num}`, sx, curY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(15, 23, 42);
    doc.text('Text Solution:', tx, curY);

    const ansDisplay = cleanPdfText(q.correctAnswerText).toUpperCase().slice(0, 10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(5, 150, 105);
    doc.text(`Ans: ${ansDisplay}`, sx + colWidth - 0.5, curY, { align: 'right' });
    curY += 3.3;

    // Tiny monospace Question ID line
    doc.setFont('courier', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text(`[${code}]`, tx, curY);
    curY += 3.8;

    // Explanation lines
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(30, 41, 59);
    expLines.forEach((line: string) => {
      if (curY + 4.3 > contentBottomY) {
        moveToNextColumnOrPage(15);
      }
      doc.text(line, activeColX() + labelW, curY);
      curY += 3.95;
    });

    // Video Solution QR Code & Clickable Link
    if (hasHttpVideo || hasUploadedVideo) {
      curY += 1.5;
      if (curY + (qrDataUrl ? qrSize + 6 : 6) > contentBottomY) {
        moveToNextColumnOrPage(15);
      }
      const vx = activeColX() + labelW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(15, 23, 42);
      doc.text('Video Solution:', vx, curY);
      curY += 2.2;

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', vx, curY, qrSize, qrSize);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(37, 99, 235);
        doc.textWithLink('Watch Video ->', vx + qrSize + 3, curY + 10, { url: rawVideo });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        doc.text('Scan QR or click link', vx + qrSize + 3, curY + 14);
        curY += qrSize + 2.5;
      } else if (hasHttpVideo) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(37, 99, 235);
        doc.textWithLink(rawVideo.slice(0, 48), vx, curY + 2.5, { url: rawVideo });
        curY += 5.5;
      } else if (hasUploadedVideo) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.2);
        doc.setTextColor(67, 56, 202);
        doc.text('Playable inside PrepVault Quiz Mode.', vx, curY + 2.5);
        curY += 5;
      }
    }

    curY += 4.2;
    pageMaxY = Math.max(pageMaxY, curY);
  });

  finalizeColumnDivider();

  // =========================================================================
  // FOOTER ON EVERY PAGE (Clean PrepVault brand links & Page X of Y)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerLineY, pageWidth - marginX, footerLineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(5, 150, 105);
    doc.text('PrepVault', marginX + 2, pageHeight - 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `PrepVault App   |   ${inferredKind === 'dpp' ? 'DPP Sheet' : inferredKind === 'pyq' ? 'PYQ Archive' : 'Practice Sheet'}   |   Auto-Generated PDF`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX - 2, pageHeight - 8, {
      align: 'right',
    });
  }

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const fileName = makeSafeFileName(`${opts.title}-${inferredKind}`);
  return { blob, url, fileName, questionCount: opts.questions.length };
}
