import React, { useState } from 'react';
import { BlogPost } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { formatBlogDate, isSafeHttpUrl } from '../../firebase/blogService';
import { ArrowRight, Check, ExternalLink, Share2 } from 'lucide-react';

interface BlogArticleTemplateProps {
  post: BlogPost;
  isPreview?: boolean;
  relatedPosts?: BlogPost[];
  onSelectRelated?: (postId: string) => void;
  onCopyLink?: (post: BlogPost) => void;
}

type ParsedBlock =
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; text: string };

/**
 * Safe plain-text parser: renders strictly as React elements (zero raw HTML injection).
 * Supports "## Section Heading", "- Bullet point", and blank-line separated paragraphs.
 */
function parseArticleBody(body: string): ParsedBlock[] {
  const lines = (body || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ').trim() });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'list', items: [...listItems] });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', text: trimmed.slice(3).trim() });
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', text: trimmed.slice(2).trim() });
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      flushParagraph();
      listItems.push(trimmed.replace(/^[-*•]\s+/, '').trim());
      continue;
    }
    flushList();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushList();
  return blocks;
}

/**
 * Single uniform editorial template used across ALL blog posts
 * (both on the public Blog Site reader and inside the Admin Panel live preview).
 */
export const BlogArticleTemplate: React.FC<BlogArticleTemplateProps> = ({
  post,
  isPreview = false,
  relatedPosts = [],
  onSelectRelated,
  onCopyLink,
}) => {
  const [copied, setCopied] = useState(false);

  const examLabel =
    post.targetExam === 'all'
      ? 'All Exams'
      : EXAMS_LIST.find(e => e.id === post.targetExam)?.shortName || post.targetExam;

  const preset = getBannerPreset(post.coverBanner);
  const safeCoverImg = isSafeImageBannerUrl(post.coverBanner);
  const safeRefUrl = isSafeHttpUrl(post.referenceUrl);
  const parsedBlocks = parseArticleBody(post.body);
  const publishedDate = formatBlogDate(post.updatedAt || post.createdAt || (isPreview ? new Date().toISOString() : null));

  const firstParagraphIdx = parsedBlocks.findIndex(b => b.type === 'paragraph');

  const handleShare = () => {
    if (onCopyLink) {
      onCopyLink(post);
    } else if (typeof window !== 'undefined' && navigator.clipboard) {
      const url = `${window.location.origin}${window.location.pathname}#blog/${post.id}`;
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <article className="w-full max-w-3xl mx-auto">
      {/* 1. Uniform Editorial Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
          <span className="font-semibold text-emerald-700">{post.category}</span>
          <span aria-hidden="true">·</span>
          <span>{examLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{publishedDate}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{post.readMinutes} min read</span>
          {!post.isPublished && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-700">Draft</span>
            </>
          )}
          {post.isPinned && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-900">Featured</span>
            </>
          )}
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.16] text-balance">
          {post.title || 'Article headline'}
        </h1>

        {post.subtitle && (
          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
            {post.subtitle}
          </p>
        )}

        {/* Byline + Share Row */}
        <div className="flex items-center justify-between gap-4 pt-3 pb-5 border-b border-slate-200/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(post.authorName || 'E').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-semibold text-slate-900 truncate">
                {post.authorName || 'Editorial Team'}
              </div>
              <div className="text-xs text-slate-500">PrepVault Editorial</div>
            </div>
          </div>

          {!isPreview && (
            <button
              type="button"
              onClick={handleShare}
              className="h-9 px-3.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Link copied' : 'Share'}</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Uniform 16:9 Cover Visual */}
      <figure className="mt-7">
        <div className={`relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-slate-200/80 ${preset.gradientClass}`}>
          {safeCoverImg ? (
            <img
              src={post.coverBanner}
              alt={post.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={e => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent">
              <span className={`text-xs font-semibold tracking-wide ${preset.accentTextClass}`}>
                {post.category} · {examLabel}
              </span>
              <span className="font-display text-xl sm:text-2xl font-bold text-white mt-1.5 max-w-xl leading-snug line-clamp-2">
                {post.title}
              </span>
            </div>
          )}
        </div>
        <figcaption className="mt-2.5 text-xs text-slate-500">
          {post.category} — {examLabel} · Published {publishedDate}
        </figcaption>
      </figure>

      {/* 3. Uniform Quick Info Grid (Consistent on Every Article) */}
      <dl className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 px-5 bg-white border border-slate-200/80 rounded-2xl">
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Category</dt>
          <dd className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{post.category}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Applicable Exam</dt>
          <dd className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{examLabel}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Reading Time</dt>
          <dd className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">{post.readMinutes} min</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">
            {post.importantDate ? 'Important Date' : 'Last Updated'}
          </dt>
          <dd className="text-sm font-semibold text-emerald-700 mt-0.5 tabular-nums truncate">
            {post.importantDate || publishedDate}
          </dd>
        </div>
      </dl>

      {/* 4. Standardized Key Takeaways Section */}
      {post.highlights.length > 0 && (
        <section className="mt-8 p-6 bg-white border border-slate-200/80 rounded-2xl space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Key Takeaways
          </h2>
          <ol className="divide-y divide-slate-100">
            {post.highlights.map((point, idx) => (
              <li key={idx} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3.5 text-sm text-slate-700 leading-relaxed">
                <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums pt-0.5 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 5. Uniform Long-Form Reading Body (65-75ch Optimal Measure) */}
      <div className="mt-8 max-w-2xl mx-auto space-y-5 text-[15.5px] sm:text-base leading-[1.78] text-slate-800">
        {parsedBlocks.length === 0 ? (
          <p className="text-slate-400 italic">Article content will appear here.</p>
        ) : (
          parsedBlocks.map((block, index) => {
            if (block.type === 'heading') {
              return (
                <h2
                  key={index}
                  className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight pt-4 leading-snug"
                >
                  {block.text}
                </h2>
              );
            }
            if (block.type === 'list') {
              return (
                <ul key={index} className="space-y-2.5 pl-5 list-disc marker:text-emerald-600 text-slate-700">
                  {block.items.map((item, li) => (
                    <li key={li} className="leading-[1.7]">
                      {item}
                    </li>
                  ))}
                </ul>
              );
            }
            const isOpening = index === firstParagraphIdx;
            return (
              <p
                key={index}
                className={
                  isOpening
                    ? 'first-letter:font-display first-letter:text-4xl first-letter:font-bold first-letter:text-slate-900 first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:leading-none'
                    : ''
                }
              >
                {block.text}
              </p>
            );
          })
        )}
      </div>

      {/* 6. Uniform Official Reference Block */}
      {safeRefUrl && (
        <section className="mt-10 max-w-2xl mx-auto p-5 bg-white border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500">Official Reference Link</div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {post.referenceLabel || 'Open Official Source'}
            </div>
            <div className="text-xs text-slate-500 truncate">{post.referenceUrl}</div>
          </div>
          <a
            href={post.referenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Visit Source</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </section>
      )}

      {/* 7. Uniform Tags Footer */}
      {post.tags.length > 0 && (
        <footer className="mt-10 max-w-2xl mx-auto pt-5 border-t border-slate-200/90 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Topics:</span>
          {post.tags.map((tag, idx) => (
            <React.Fragment key={tag}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{tag}</span>
            </React.Fragment>
          ))}
        </footer>
      )}

      {/* 8. Related Articles Strip (Uniform Card Template) */}
      {!isPreview && relatedPosts.length > 0 && onSelectRelated && (
        <section className="mt-14 pt-8 border-t border-slate-200/90 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900">More from the Blog</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedPosts.slice(0, 3).map(rel => {
              const relPreset = getBannerPreset(rel.coverBanner);
              const relSafeImg = isSafeImageBannerUrl(rel.coverBanner);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRelated(rel.id)}
                  className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl overflow-hidden text-left flex flex-col transition-colors group cursor-pointer"
                >
                  <div className={`relative aspect-[16/10] w-full overflow-hidden ${relPreset.gradientClass}`}>
                    {relSafeImg && (
                      <img
                        src={rel.coverBanner}
                        alt={rel.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={e => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-emerald-700">{rel.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{rel.readMinutes} min</span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug line-clamp-2">
                      {rel.title}
                    </h3>
                    <div className="mt-auto pt-2 text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
                      <span>Read</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </article>
  );
};
