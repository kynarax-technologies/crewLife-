import { useEffect, useState } from 'react';
import { authFetch } from '../../lib/firebase';
import { isAllowedLandmarkUrl } from '../../lib/tripLandmarks';

interface LandmarkState {
  imageUrl: string | null;
  landmarkTitle: string;
}

interface DestinationLandmarkProps {
  destination: string;
  className?: string;
}

// Client cache keyed by lowercase destination to avoid repeat requests while navigating tabs
const clientLandmarkCache = new Map<string, LandmarkState>();

export function DestinationLandmark({
  destination,
  className = '',
}: DestinationLandmarkProps) {
  const key = destination.trim().toLowerCase();
  const [landmark, setLandmark] = useState<LandmarkState>(
    () => clientLandmarkCache.get(key) ?? { imageUrl: null, landmarkTitle: destination },
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (!key) {
      setLandmark({ imageUrl: null, landmarkTitle: '' });
      return;
    }
    const cached = clientLandmarkCache.get(key);
    if (cached) {
      setLandmark(cached);
      return;
    }

    let cancelled = false;
    authFetch(`/api/trips/landmark?destination=${encodeURIComponent(destination.trim())}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const safeUrl =
          typeof data.imageUrl === 'string' && isAllowedLandmarkUrl(data.imageUrl)
            ? data.imageUrl
            : null;
        const next: LandmarkState = {
          imageUrl: safeUrl,
          landmarkTitle:
            typeof data.landmarkTitle === 'string' && data.landmarkTitle
              ? data.landmarkTitle
              : destination,
        };
        clientLandmarkCache.set(key, next);
        setLandmark(next);
      })
      .catch(() => {
        if (!cancelled) {
          setLandmark({ imageUrl: null, landmarkTitle: destination });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [destination, key]);

  const showImage = Boolean(landmark.imageUrl) && !imgError;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-[#2B1B59] via-[#3E247A] to-[#6B2B57] shadow-[0_8px_20px_-10px_rgba(0,0,0,0.65)] ${className}`}
      title={landmark.landmarkTitle || destination}
    >
      {showImage ? (
        <img
          src={landmark.imageUrl!}
          alt={`${landmark.landmarkTitle || destination} landmark`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        /* Clean twilight skyline silhouette fallback when offline or landmark image unavailable */
        <svg
          viewBox="0 0 140 96"
          fill="none"
          aria-hidden="true"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id="cl-sky-fb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#311C68" />
              <stop offset="65%" stopColor="#66379D" />
              <stop offset="100%" stopColor="#A64D79" />
            </linearGradient>
          </defs>
          <rect width="140" height="96" fill="url(#cl-sky-fb)" />
          <circle cx="106" cy="24" r="11" fill="#F9D8A1" fillOpacity="0.82" />
          <path
            d="M0 96V68H18V56H30V72H44V46H50V32H54V46H60V70H74V52H88V64H102V42H114V60H126V54H140V96H0Z"
            fill="#140C2A"
            fillOpacity="0.86"
          />
          <rect x="48" y="54" width="3" height="3" fill="#F9D8A1" fillOpacity="0.7" />
          <rect x="54" y="60" width="3" height="3" fill="#F9D8A1" fillOpacity="0.6" />
          <rect x="106" y="48" width="3" height="3" fill="#F9D8A1" fillOpacity="0.7" />
        </svg>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E0A1D]/55 via-transparent to-transparent"
      />
    </div>
  );
}
