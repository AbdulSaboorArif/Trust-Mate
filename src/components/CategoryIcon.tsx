import { useState } from 'react';
import {
  Camera,
  Cpu,
  Hammer,
  Paintbrush,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';

export function CategoryIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: string;
  className?: string;
}) {
  switch (name) {
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'Wind':
      return <Wind className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Paintbrush':
      return <Paintbrush className={className} />;
    case 'Hammer':
      return <Hammer className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'ShieldAlert':
      return <ShieldAlert className={className} />;
    case 'Camera':
      return <Camera className={className} />;
    case 'Truck':
      return <Truck className={className} />;
    default:
      return <Wrench className={className} />;
  }
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const initials = (fallbackLabel || alt || 'KC')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    return (
      <div
        className={`bg-gradient-to-br from-slate-800 via-slate-900 to-teal-900 text-white flex flex-col items-center justify-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        {initials ? (
          <span className="font-display font-bold text-lg tracking-tight">{initials}</span>
        ) : (
          <User className="w-6 h-6 text-teal-300" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
