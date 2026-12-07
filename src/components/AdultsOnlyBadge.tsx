import React from 'react';

interface AdultsOnlyBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const AdultsOnlyBadge: React.FC<AdultsOnlyBadgeProps> = ({
  size = 'sm',
  className = '',
}) => {
  const dims =
    size === 'lg'
      ? { box: 'w-8 h-8 text-[14px]', plus: 'text-[14px] -top-1.5 -right-2', pad: 'pr-2 pt-1' }
      : size === 'md'
      ? { box: 'w-7 h-7 text-[12px]', plus: 'text-[12px] -top-1 -right-1.5', pad: 'pr-1.5 pt-0.5' }
      : size === 'xs'
      ? { box: 'w-[22px] h-[22px] text-[10px]', plus: 'text-[10px] -top-1 -right-1.5', pad: 'pr-1.5 pt-0.5' }
      : { box: 'w-6 h-6 text-[11px]', plus: 'text-[11px] -top-1 -right-1.5', pad: 'pr-1.5 pt-0.5' };

  return (
    <span
      className={`inline-flex items-center select-none pointer-events-none shrink-0 align-middle ${dims.pad} ${className}`}
      aria-label="18+ Adults Only"
      title="18+ Adults Only"
    >
      <span className="relative inline-flex items-center justify-center">
        <span
          style={{ borderRadius: '8px 2px 8px 8px' }}
          className={`${dims.box} bg-[#E50914] text-white font-black flex items-center justify-center leading-none tracking-tight shadow-[0_2px_10px_rgba(229,9,20,0.55)]`}
        >
          18
        </span>
        <span
          aria-hidden="true"
          className={`absolute ${dims.plus} font-black text-[#E50914] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]`}
        >
          +
        </span>
      </span>
    </span>
  );
};
