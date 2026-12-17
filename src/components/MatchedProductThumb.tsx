import React from 'react';
import { ResilientImage } from './ResilientImage';
import { useProductImageBackground } from '../utils/imageBgSampler';

interface MatchedProductThumbProps {
  src?: string | null;
  alt: string;
  className?: string;
  imageClassName?: string;
  onClick?: () => void;
  asButton?: boolean;
  ariaLabel?: string;
}

export function MatchedProductThumb({
  src,
  alt,
  className = '',
  imageClassName = 'w-full h-full object-contain',
  onClick,
  asButton = false,
  ariaLabel,
}: MatchedProductThumbProps) {
  const { handleSampled, stageStyle } = useProductImageBackground(src);

  if (asButton) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || alt}
        style={stageStyle}
        className={className}
      >
        <ResilientImage
          src={src}
          alt={alt}
          seamless
          onBackgroundSampled={handleSampled}
          className={imageClassName}
        />
      </button>
    );
  }

  return (
    <div style={stageStyle} className={className}>
      <ResilientImage
        src={src}
        alt={alt}
        seamless
        onBackgroundSampled={handleSampled}
        className={imageClassName}
      />
    </div>
  );
}
