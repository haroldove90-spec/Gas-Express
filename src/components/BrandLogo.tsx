import React, { useState } from 'react';
import { Flame } from 'lucide-react';

interface BrandLogoProps {
  className?: string;
  alt?: string;
  customLogoUrl?: string;
  showSubtitle?: boolean;
}

/**
 * Modern Brand Logo for Gas a Domicilio.
 * Displays energy-blue & vibrant orange flame emblem with typography.
 * Supports custom logo URL overrides whenever the user uploads their own logo.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  className,
  alt = 'Gas a Domicilio Express',
  customLogoUrl,
  showSubtitle = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (customLogoUrl && !imgFailed) {
    return (
      <img
        src={customLogoUrl}
        alt={alt}
        className={className || 'h-10 w-auto object-contain'}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className || ''}`}>
      <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-700 via-blue-600 to-cyan-500 text-white shadow-md shadow-blue-500/20 shrink-0">
        <Flame className="w-6 h-6 text-amber-300 fill-amber-300 drop-shadow-sm" />
      </div>
      <div className="flex flex-col leading-tight">
        <div className="flex items-center gap-1 font-display font-extrabold tracking-tight text-lg text-neutral-900">
          <span>Gas</span>
          <span className="text-blue-600">Express</span>
        </div>
        {showSubtitle && (
          <span className="text-[10px] font-semibold text-neutral-500 tracking-wider uppercase">
            Pipas & Cilindros
          </span>
        )}
      </div>
    </div>
  );
};
