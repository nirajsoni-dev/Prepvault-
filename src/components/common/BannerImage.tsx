import React, { useEffect, useState } from 'react';
import {
  extractUploadedMediaId,
  isPresetBanner,
  isSafeImageBannerUrl,
} from '../../utils/banners';
import {
  fetchUploadedMediaDataUrl,
  getCachedMediaDataUrl,
} from '../../firebase/mediaService';

export function useResolvedBannerSrc(src?: string): string | null {
  const trimmed = (src || '').trim();
  const mediaId = extractUploadedMediaId(trimmed);

  const [resolved, setResolved] = useState<string | null>(() => {
    if (!trimmed || isPresetBanner(trimmed)) return null;
    if (mediaId) return getCachedMediaDataUrl(mediaId);
    return isSafeImageBannerUrl(trimmed) ? trimmed : null;
  });

  useEffect(() => {
    if (!trimmed || isPresetBanner(trimmed)) {
      setResolved(null);
      return undefined;
    }
    if (!mediaId) {
      setResolved(isSafeImageBannerUrl(trimmed) ? trimmed : null);
      return undefined;
    }

    const immediate = getCachedMediaDataUrl(mediaId);
    if (immediate) {
      setResolved(immediate);
      return undefined;
    }

    let cancelled = false;
    setResolved(null);
    fetchUploadedMediaDataUrl(mediaId).then(dataUrl => {
      if (!cancelled) {
        setResolved(dataUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, mediaId]);

  return resolved;
}

interface BannerImageProps {
  src?: string;
  alt: string;
  className?: string;
  onBroken?: () => void;
}

export const BannerImage: React.FC<BannerImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  onBroken,
}) => {
  const resolvedSrc = useResolvedBannerSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) return null;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        setFailed(true);
        onBroken?.();
      }}
    />
  );
};
