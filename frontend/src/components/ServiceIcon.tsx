import { useState } from 'react';
import { resolveCatalogIcon } from '../utils/icon';
import { serviceIconValue } from '../utils/serviceIcon';

interface ServiceIconProps {
  name: string;
  icon?: string | null;
  /** Wrapper sizing/looks, e.g. `h-10 w-10 rounded-xl bg-surface`. */
  className?: string;
  /** Letter fallback styling. */
  letterClassName?: string;
  /** Image sizing. */
  imgClassName?: string;
  alt?: string;
}

/** Locally cached catalog artwork with a graceful initial-letter fallback. */
export function ServiceIcon({
  name,
  icon,
  className = 'h-10 w-10',
  letterClassName = 'text-sm font-bold text-[color:var(--launcher-fg)]/90',
  imgClassName = 'h-6 w-6',
  alt = '',
}: ServiceIconProps) {
  const [failed, setFailed] = useState(false);
  const value = serviceIconValue({ name, icon });
  const src = value && !failed ? resolveCatalogIcon(value) : null;
  const initial = name.trim().charAt(0).toUpperCase() || '?';

  return (
    <div className={`${className} flex items-center justify-center overflow-hidden shrink-0`}>
      {src ? (
        <img
          src={src}
          alt={alt}
          className={`${imgClassName} object-contain`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className={letterClassName}>{initial}</span>
      )}
    </div>
  );
}
