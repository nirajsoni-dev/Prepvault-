import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HomeBanner } from '../../types';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { BannerImage } from '../common/BannerImage';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

interface HomeBannerSliderProps {
  banners: HomeBanner[];
  onOpenCourse: (courseId: string) => void;
  onOpenBlog: (postId: string) => void;
  maxSlides?: number;
}

const AUTO_SLIDE_INTERVAL_MS = 5000;

export const HomeBannerSlider: React.FC<HomeBannerSliderProps> = ({
  banners,
  onOpenCourse,
  onOpenBlog,
  maxSlides = 6,
}) => {
  const slides = useMemo(
    () =>
      banners
        .filter(b => b.isActive)
        .slice(0, Math.max(1, Math.min(6, maxSlides))),
    [banners, maxSlides]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (slides.length <= 1 || isPaused || prefersReducedMotion) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % slides.length);
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused, prefersReducedMotion]);

  if (slides.length === 0) return null;

  const currentIndex = Math.min(activeIndex, slides.length - 1);

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex(prev => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex(prev => (prev + 1) % slides.length);
  };

  const handleActivate = (banner: HomeBanner) => {
    if (banner.linkType === 'course' && banner.linkTargetId) {
      onOpenCourse(banner.linkTargetId);
    } else if (banner.linkType === 'blog' && banner.linkTargetId) {
      onOpenBlog(banner.linkTargetId);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) {
        setActiveIndex(prev => (prev + 1) % slides.length);
      } else {
        setActiveIndex(prev => (prev - 1 + slides.length) % slides.length);
      }
    }
  };

  return (
    <section
      aria-label="Featured updates"
      aria-roledescription="carousel"
      className="relative group"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-900 aspect-[16/7] sm:aspect-[21/7] min-h-[168px] max-h-[260px]">
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {slides.map((banner, idx) => {
            const preset = getBannerPreset(banner.bannerMedia);
            const hasSafeImg = isSafeImageBannerUrl(banner.bannerMedia) && !brokenImages[banner.id];
            const isLinked =
              (banner.linkType === 'course' || banner.linkType === 'blog') &&
              Boolean(banner.linkTargetId);
            const defaultCta =
              banner.linkType === 'course'
                ? 'Explore Course'
                : banner.linkType === 'blog'
                  ? 'Read Article'
                  : '';
            const ctaText = (banner.ctaLabel || defaultCta).trim();
            const typeCaption =
              banner.linkType === 'course'
                ? 'Featured Course'
                : banner.linkType === 'blog'
                  ? 'Latest Update'
                  : 'Announcement';

            const slideInner = (
              <>
                {/* Background image or curated gradient preset */}
                {hasSafeImg && (
                  <BannerImage
                    src={banner.bannerMedia}
                    alt={banner.title}
                    className="absolute inset-0 w-full h-full object-cover"
                    onBroken={() =>
                      setBrokenImages(prev => ({ ...prev, [banner.id]: true }))
                    }
                  />
                )}
                {/* Subtle architectural grid sheen when using preset gradient */}
                {!hasSafeImg && (
                  <div
                    className="absolute inset-0 opacity-20 pointer-events-none"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 82% 28%, rgba(255,255,255,0.45) 0%, transparent 48%), linear-gradient(120deg, rgba(255,255,255,0.08) 0%, transparent 60%)',
                    }}
                  />
                )}
                {/* Measured scrim ensuring crisp contrast over photography or gradients */}
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/88 via-slate-950/58 to-slate-950/20 pointer-events-none" />

                {/* Foreground editorial copy */}
                <div className="relative z-10 h-full w-full flex flex-col justify-between p-5 sm:p-7 lg:p-8 pr-12 sm:pr-16">
                  <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-emerald-300">
                    <span>{typeCaption}</span>
                    {slides.length > 1 && (
                      <>
                        <span className="text-white/40" aria-hidden="true">·</span>
                        <span className="text-white/70 font-mono tabular-nums">
                          {idx + 1}/{slides.length}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="max-w-xl space-y-1.5 sm:space-y-2 pb-4 sm:pb-2">
                    <h2 className="font-display text-lg sm:text-2xl lg:text-[26px] font-bold tracking-tight text-white leading-tight line-clamp-2">
                      {banner.title}
                    </h2>
                    {banner.subtitle && (
                      <p className="text-xs sm:text-sm text-slate-200/95 leading-snug line-clamp-2">
                        {banner.subtitle}
                      </p>
                    )}
                    {isLinked && ctaText && (
                      <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-white group-hover:text-emerald-300 transition-colors">
                        <span>{ctaText}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    )}
                  </div>
                </div>
              </>
            );

            if (isLinked) {
              return (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => handleActivate(banner)}
                  aria-label={`${banner.title} — ${ctaText || 'Open'}`}
                  className={`relative w-full h-full shrink-0 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-inset ${preset.gradientClass}`}
                >
                  {slideInner}
                </button>
              );
            }

            return (
              <div
                key={banner.id}
                className={`relative w-full h-full shrink-0 ${preset.gradientClass}`}
              >
                {slideInner}
              </div>
            );
          })}
        </div>

        {/* Left / Right Controls */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous banner"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/55 hover:bg-slate-950/80 text-white border border-white/15 items-center justify-center transition-colors opacity-80 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next banner"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/55 hover:bg-slate-950/80 text-white border border-white/15 items-center justify-center transition-colors opacity-80 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Bottom Rectangular Progress Dots */}
        {slides.length > 1 && (
          <div
            className="absolute bottom-3 left-5 sm:left-7 lg:left-8 z-20 flex items-center gap-1.5"
            role="tablist"
            aria-label="Banner slides"
          >
            {slides.map((slide, idx) => {
              const selected = idx === currentIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                  onClick={e => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    selected
                      ? 'w-6 bg-emerald-400'
                      : 'w-2 bg-white/45 hover:bg-white/75'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
