import React, { useEffect, useState } from 'react';
import {
  extractUploadedVideoId,
  fetchUploadedVideoDataUrl,
  getCachedVideoDataUrl,
  isUploadedVideoRef,
} from '../../firebase/videoSolutionService';
import { getSafeVideoEmbed } from '../../utils/lectureVideo';
import { ExternalLink, Loader2, PlayCircle } from 'lucide-react';

interface VideoSolutionPlayerProps {
  src?: string;
  title?: string;
  compact?: boolean;
}

export const VideoSolutionPlayer: React.FC<VideoSolutionPlayerProps> = ({
  src,
  title = 'Video solution',
  compact = false,
}) => {
  const trimmed = (src || '').trim();
  const uploadedId = extractUploadedVideoId(trimmed);

  const [resolvedUploaded, setResolvedUploaded] = useState<string | null>(() =>
    uploadedId ? getCachedVideoDataUrl(uploadedId) : null
  );
  const [loadingUploaded, setLoadingUploaded] = useState(Boolean(uploadedId && !getCachedVideoDataUrl(uploadedId)));
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    setVideoError(false);
    if (!uploadedId) {
      setResolvedUploaded(null);
      setLoadingUploaded(false);
      return undefined;
    }

    const immediate = getCachedVideoDataUrl(uploadedId);
    if (immediate) {
      setResolvedUploaded(immediate);
      setLoadingUploaded(false);
      return undefined;
    }

    let cancelled = false;
    setLoadingUploaded(true);
    fetchUploadedVideoDataUrl(uploadedId).then(dataUrl => {
      if (!cancelled) {
        setResolvedUploaded(dataUrl);
        setLoadingUploaded(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [uploadedId]);

  if (!trimmed) return null;

  // 1. Uploaded compact clip (video://<id>)
  if (isUploadedVideoRef(trimmed)) {
    if (loadingUploaded) {
      return (
        <div
          className={`w-full rounded-xl bg-slate-900 text-slate-300 flex items-center justify-center gap-2 text-xs ${
            compact ? 'h-40' : 'aspect-video'
          }`}
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading video solution...</span>
        </div>
      );
    }
    if (!resolvedUploaded || videoError) {
      return (
        <div className="w-full rounded-xl bg-slate-100 border border-slate-200 px-4 py-6 text-center text-xs text-slate-600">
          Video solution could not be loaded.
        </div>
      );
    }
    return (
      <div className="w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
        <video
          src={resolvedUploaded}
          controls
          playsInline
          preload="metadata"
          className={`w-full bg-black ${compact ? 'max-h-56' : 'aspect-video'}`}
          onError={() => setVideoError(true)}
        />
      </div>
    );
  }

  // 2. External link (YouTube, Vimeo, Google Drive, direct MP4/WebM, or generic link)
  const embed = getSafeVideoEmbed(trimmed, false);
  if (embed.kind === 'none') {
    return (
      <div className="w-full rounded-xl bg-slate-100 border border-slate-200 px-4 py-4 text-xs text-slate-600">
        Invalid video URL. Use a valid HTTPS link (YouTube, Vimeo, Google Drive, or MP4).
      </div>
    );
  }

  if (embed.kind === 'video') {
    return (
      <div className="w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
        <video
          src={embed.src}
          controls
          playsInline
          preload="metadata"
          className={`w-full bg-black ${compact ? 'max-h-56' : 'aspect-video'}`}
          onError={() => setVideoError(true)}
        />
      </div>
    );
  }

  if (embed.supportsIframe) {
    return (
      <div className="w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200 aspect-video">
        <iframe
          src={embed.src}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <a
      href={embed.src}
      target="_blank"
      rel="noopener noreferrer"
      className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <PlayCircle className="w-4 h-4 text-emerald-300 shrink-0" />
        <span className="truncate">Watch Video Solution ({embed.platformLabel})</span>
      </span>
      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
    </a>
  );
};
