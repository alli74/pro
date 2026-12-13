import React from 'react';
import { getReviewAvatar } from '../lib/reviewAvatars';

interface ReviewAvatarProps {
  avatarId?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

export function ReviewAvatar({
  avatarId,
  alt,
  size = 'md',
  className = '',
}: ReviewAvatarProps) {
  const avatar = getReviewAvatar(avatarId);

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ring-1 ring-black/10 ${avatar.bgClass} ${SIZE_CLASSES[size]} ${className}`.trim()}
    >
      <img
        src={avatar.imageUrl}
        alt={alt || 'Customer avatar'}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover ${avatar.imageScaleClass || ''}`.trim()}
      />
    </span>
  );
}
