import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';
import {
  getCachedImageBackground,
  sampleImageElementBackground,
  type ImageBackgroundMatch,
} from '../utils/imageBgSampler';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  decoding?: 'async' | 'sync' | 'auto';
  width?: number;
  height?: number;
  seamless?: boolean;
  onBackgroundSampled?: (match: ImageBackgroundMatch) => void;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  decoding = 'async',
  width,
  height,
  seamless = false,
  onBackgroundSampled,
}: ResilientImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [detectedMatch, setDetectedMatch] = useState<ImageBackgroundMatch | null>(() =>
    getCachedImageBackground(src)
  );

  useEffect(() => {
    setFailed(false);
    const cached = getCachedImageBackground(src);
    setDetectedMatch(cached);
    if (cached && onBackgroundSampled) {
      onBackgroundSampled(cached);
    }
  }, [src, onBackgroundSampled]);

  const runSample = useCallback(() => {
    const img = imgRef.current;
    if (!img || !src) return;
    if (!seamless && !onBackgroundSampled) return;

    const match = sampleImageElementBackground(img, src, (asyncMatch) => {
      setDetectedMatch(asyncMatch);
      onBackgroundSampled?.(asyncMatch);
    });
    if (match) {
      setDetectedMatch(match);
      onBackgroundSampled?.(match);
    }
  }, [src, seamless, onBackgroundSampled]);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      runSample();
    }
  }, [src, runSample]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-neutral-100 text-slate-400 p-4 text-center ${className}`}
        aria-label={alt}
      >
        <Package className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-xs font-medium line-clamp-2 max-w-[16ch]">{alt}</span>
      </div>
    );
  }

  // Only apply drop-shadow cutout styling when actual sampled pixels confirm a transparent background
  const seamlessClass =
    seamless && detectedMatch?.isTransparent ? 'studio-seamless-png' : '';

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding={decoding}
      width={width}
      height={height}
      referrerPolicy="no-referrer"
      onLoad={runSample}
      onError={() => setFailed(true)}
      className={`${className} ${seamlessClass}`.trim()}
    />
  );
}
