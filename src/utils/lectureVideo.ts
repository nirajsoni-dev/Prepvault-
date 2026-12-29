import { isSafeHttpUrl } from '../firebase/adminService';

export type VideoEmbedKind = 'youtube' | 'vimeo' | 'video' | 'external' | 'none';

export interface VideoEmbedInfo {
  kind: VideoEmbedKind;
  src: string;
  platformLabel: string;
  supportsIframe: boolean;
}

export function getSafeVideoEmbed(raw?: string, autoplay = true): VideoEmbedInfo {
  if (!raw || !isSafeHttpUrl(raw)) {
    return { kind: 'none', src: '', platformLabel: 'No video', supportsIframe: false };
  }
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();

    // Direct video files (MP4 / WebM / OGG)
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return {
        kind: 'video',
        src: parsed.toString(),
        platformLabel: 'HD Video',
        supportsIframe: false,
      };
    }

    // YouTube & YouTube Live
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      const pathMatch = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
      const videoId = v && /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? v : pathMatch ? pathMatch[1] : '';
      if (videoId) {
        const auto = autoplay ? '1' : '0';
        return {
          kind: 'youtube',
          src: `https://www.youtube.com/embed/${videoId}?autoplay=${auto}&rel=0&modestbranding=1&playsinline=1`,
          platformLabel: parsed.pathname.startsWith('/live/') ? 'YouTube Live' : 'YouTube',
          supportsIframe: true,
        };
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        const auto = autoplay ? '1' : '0';
        return {
          kind: 'youtube',
          src: `https://www.youtube.com/embed/${id}?autoplay=${auto}&rel=0&modestbranding=1&playsinline=1`,
          platformLabel: 'YouTube',
          supportsIframe: true,
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/(\d{6,14})/);
      if (match) {
        const auto = autoplay ? '1' : '0';
        return {
          kind: 'vimeo',
          src: `https://player.vimeo.com/video/${match[1]}?autoplay=${auto}&title=0&byline=0`,
          platformLabel: 'Vimeo',
          supportsIframe: true,
        };
      }
    }

    // Google Drive video share links
    if (host.includes('drive.google.com')) {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,60})/);
      const idParam = parsed.searchParams.get('id');
      const driveId = fileMatch ? fileMatch[1] : idParam && /^[a-zA-Z0-9_-]{10,60}$/.test(idParam) ? idParam : '';
      if (driveId) {
        return {
          kind: 'youtube',
          src: `https://drive.google.com/file/d/${driveId}/preview`,
          platformLabel: 'Google Drive',
          supportsIframe: true,
        };
      }
    }

    return { kind: 'external', src: parsed.toString(), platformLabel: 'External Stream', supportsIframe: false };
  } catch {
    return { kind: 'none', src: '', platformLabel: 'No video', supportsIframe: false };
  }
}

export function formatScheduledDate(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatCountdown(targetIso?: string, nowMs = Date.now()): string {
  if (!targetIso) return '';
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) return '';
  const diff = target - nowMs;
  if (diff <= 0) return 'Starting now';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m`;
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}
