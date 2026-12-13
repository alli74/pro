export type ReviewAvatarId =
  | 'avatar_leo'
  | 'avatar_maya'
  | 'avatar_omar'
  | 'avatar_layla'
  | 'avatar_zoe'
  | 'avatar_6'
  | 'avatar_7'
  | 'avatar_8'
  | 'avatar_9'
  | 'avatar_10';

export interface ReviewAvatarOption {
  id: ReviewAvatarId;
  imageUrl: string;
  bgClass: string;
  imageScaleClass?: string;
}

export const REVIEW_AVATARS: readonly ReviewAvatarOption[] = [
  {
    id: 'avatar_leo',
    imageUrl: '/src/assets/images/avatar_leo_1796939181898.jpg',
    bgClass: 'bg-[#BAE6FD]',
    imageScaleClass: 'scale-[1.12]',
  },
  {
    id: 'avatar_maya',
    imageUrl: '/src/assets/images/avatar_maya_1796939182146.jpg',
    bgClass: 'bg-[#BBF7D0]',
  },
  {
    id: 'avatar_omar',
    imageUrl: '/src/assets/images/avatar_omar_1796939182529.jpg',
    bgClass: 'bg-[#FED7AA]',
  },
  {
    id: 'avatar_layla',
    imageUrl: '/src/assets/images/avatar_layla_1796939182979.jpg',
    bgClass: 'bg-[#DDD6FE]',
  },
  {
    id: 'avatar_zoe',
    imageUrl: '/src/assets/images/avatar_zoe_1796939184018.jpg',
    bgClass: 'bg-[#FEF08A]',
  },
  {
    id: 'avatar_6',
    imageUrl: '/src/assets/images/avatar_style_six_1796939687738.jpg',
    bgClass: 'bg-[#FBCFE8]',
  },
  {
    id: 'avatar_7',
    imageUrl: '/src/assets/images/avatar_style_seven_1796939687636.jpg',
    bgClass: 'bg-[#A5F3FC]',
  },
  {
    id: 'avatar_8',
    imageUrl: '/src/assets/images/avatar_style_eight_1796939686266.jpg',
    bgClass: 'bg-[#D9F99D]',
  },
  {
    id: 'avatar_9',
    imageUrl: '/src/assets/images/avatar_style_nine_1796939690082.jpg',
    bgClass: 'bg-[#FDE68A]',
  },
  {
    id: 'avatar_10',
    imageUrl: '/src/assets/images/avatar_style_ten_1796939689531.jpg',
    bgClass: 'bg-[#C7D2FE]',
  },
] as const;

export const ALLOWED_REVIEW_AVATAR_IDS = new Set<string>(REVIEW_AVATARS.map((a) => a.id));

export function isValidReviewAvatarId(value: unknown): value is ReviewAvatarId {
  return typeof value === 'string' && ALLOWED_REVIEW_AVATAR_IDS.has(value);
}

export function getReviewAvatar(avatarId?: string | null): ReviewAvatarOption {
  if (avatarId) {
    const found = REVIEW_AVATARS.find((a) => a.id === avatarId);
    if (found) return found;
  }
  return REVIEW_AVATARS[0];
}
