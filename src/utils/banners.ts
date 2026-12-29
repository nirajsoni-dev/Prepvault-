export interface BannerPreset {
  id: string;
  label: string;
  gradientClass: string;
  accentTextClass: string;
}

export const BANNER_PRESETS: BannerPreset[] = [
  {
    id: 'midnight',
    label: 'Midnight Slate',
    gradientClass: 'bg-gradient-to-br from-[#0F172A] via-slate-800 to-slate-900',
    accentTextClass: 'text-emerald-300',
  },
  {
    id: 'emerald',
    label: 'Emerald Prep',
    gradientClass: 'bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-900',
    accentTextClass: 'text-emerald-200',
  },
  {
    id: 'indigo',
    label: 'Royal Indigo',
    gradientClass: 'bg-gradient-to-br from-indigo-950 via-indigo-800 to-violet-900',
    accentTextClass: 'text-indigo-200',
  },
  {
    id: 'amber',
    label: 'Saffron Gold',
    gradientClass: 'bg-gradient-to-br from-amber-900 via-orange-800 to-slate-900',
    accentTextClass: 'text-amber-200',
  },
  {
    id: 'crimson',
    label: 'Crimson Focus',
    gradientClass: 'bg-gradient-to-br from-rose-950 via-rose-800 to-slate-900',
    accentTextClass: 'text-rose-200',
  },
  {
    id: 'ocean',
    label: 'Deep Ocean',
    gradientClass: 'bg-gradient-to-br from-sky-950 via-cyan-800 to-slate-900',
    accentTextClass: 'text-cyan-200',
  },
];

export const PRESET_PREFIX = 'preset:';
export const MEDIA_PREFIX = 'media://';

export function isPresetBanner(bannerUrl?: string): boolean {
  return Boolean(bannerUrl && bannerUrl.startsWith(PRESET_PREFIX));
}

export function isUploadedMediaBanner(bannerUrl?: string): boolean {
  if (!bannerUrl) return false;
  const trimmed = bannerUrl.trim();
  return /^media:\/\/[a-zA-Z0-9_-]{4,128}$/.test(trimmed);
}

export function extractUploadedMediaId(bannerUrl?: string): string | null {
  if (!bannerUrl) return null;
  const trimmed = bannerUrl.trim();
  if (!isUploadedMediaBanner(trimmed)) return null;
  return trimmed.slice(MEDIA_PREFIX.length);
}

export function getBannerPreset(bannerUrl?: string): BannerPreset {
  if (bannerUrl && bannerUrl.startsWith(PRESET_PREFIX)) {
    const id = bannerUrl.slice(PRESET_PREFIX.length);
    return BANNER_PRESETS.find(p => p.id === id) || BANNER_PRESETS[0];
  }
  return BANNER_PRESETS[0];
}

export function isSafeImageBannerUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith(PRESET_PREFIX)) return false;
  if (isUploadedMediaBanner(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeBannerValue(raw?: string): string {
  const trimmed = (raw || '').trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith(PRESET_PREFIX)) {
    const id = trimmed.slice(PRESET_PREFIX.length);
    return BANNER_PRESETS.some(p => p.id === id) ? `${PRESET_PREFIX}${id}` : '';
  }
  if (isUploadedMediaBanner(trimmed)) {
    return trimmed;
  }
  return isSafeImageBannerUrl(trimmed) ? trimmed : '';
}

export function sanitizeQuestionImageUrl(raw?: string): string {
  const trimmed = (raw || '').trim().slice(0, 500);
  if (!trimmed) return '';
  if (isUploadedMediaBanner(trimmed)) return trimmed;
  return isSafeImageBannerUrl(trimmed) ? trimmed : '';
}

