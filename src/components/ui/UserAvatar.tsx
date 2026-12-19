import { useEffect, useState } from 'react';
import { getInitials } from '../../lib/dashboardMetrics';

interface UserAvatarProps {
  avatarUrl?: string | null;
  fullName?: string;
  email?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showOnlineDot?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const DOT_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-2 h-2 right-0 bottom-0 ring-[1.5px]',
  md: 'w-2.5 h-2.5 right-0 bottom-0 ring-2',
  lg: 'w-3 h-3 right-0.5 bottom-0.5 ring-2',
  xl: 'w-3.5 h-3.5 right-1 bottom-1 ring-2',
};

function isSafeImageSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function UserAvatar({
  avatarUrl,
  fullName = '',
  email = '',
  size = 'md',
  showOnlineDot = false,
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImg = !imgFailed && isSafeImageSrc(avatarUrl);
  const initials = getInitials(fullName, email);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {showImg ? (
        <img
          src={avatarUrl!}
          alt={fullName || email || 'User profile photo'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-cl-purple/40 bg-cl-elevated`}
        />
      ) : (
        <div
          aria-label={fullName || email || 'User avatar'}
          className={`${SIZE_CLASSES[size]} rounded-full bg-cl-purple/25 border border-cl-purple/45 text-cl-text font-display font-bold flex items-center justify-center`}
        >
          {initials}
        </div>
      )}
      {showOnlineDot && (
        <span
          aria-hidden="true"
          className={`absolute rounded-full bg-[#42C99A] ring-cl-surface ${DOT_CLASSES[size]}`}
        />
      )}
    </div>
  );
}
