import React, { useState } from 'react';
import { BRAND_CONFIG } from '../config/brand.ts';

interface BrandLogoProps {
  variant?: 'icon' | 'horizontal' | 'square';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 24,
  md: 32,
  lg: 44,
  xl: 64,
};

export const RupeeCandlestickSvg: React.FC<{ px: number; className?: string }> = ({
  px,
  className = '',
}) => (
  <svg
    width={px}
    height={px}
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    {/* Bold ₹ Symbol (Black on light, crisp off-white on dark) */}
    <path
      d="M22 22H76L71 32H55.5C60.5 35.5 64 41 64.8 47H76L71 57H64.5C62.5 69.5 52 77 37.5 78.2L65 104H47.5L22 78.5V67.5H34.5C44.5 67.5 51 63.5 52.5 57H22L27 47H52C50.5 40.5 44.5 35.5 34.5 35.5H22V22Z"
      className="fill-[#171717] dark:fill-slate-100"
    />

    {/* Red & Green Candlesticks on lower right */}
    <rect x="57" y="80" width="6" height="16" rx="1" fill="#16A34A" />
    <line x1="60" y1="75" x2="60" y2="100" stroke="#16A34A" strokeWidth="2" />

    <rect x="68" y="72" width="7" height="18" rx="1" fill="#E53935" />
    <line x1="71.5" y1="66" x2="71.5" y2="95" stroke="#E53935" strokeWidth="2" />

    <rect x="80" y="64" width="7" height="19" rx="1" fill="#16A34A" />
    <line x1="83.5" y1="58" x2="83.5" y2="88" stroke="#16A34A" strokeWidth="2" />

    <rect x="92" y="55" width="7" height="18" rx="1" fill="#E53935" />
    <line x1="95.5" y1="49" x2="95.5" y2="78" stroke="#E53935" strokeWidth="2" />

    <rect x="104" y="46" width="7" height="20" rx="1" fill="#16A34A" />
    <line x1="107.5" y1="40" x2="107.5" y2="72" stroke="#16A34A" strokeWidth="2" />

    {/* Complementary Red Swoosh Accent */}
    <path
      d="M17 72C26 83 51 74 79 49"
      stroke="#E53935"
      strokeWidth="5"
      strokeLinecap="round"
    />

    {/* Upward Green Growth Arrow */}
    <path
      d="M23 75C48 73 74 56 97 27"
      stroke="#16A34A"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <path d="M84 25L106 18L102 41L95 31L84 25Z" fill="#16A34A" />
  </svg>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'horizontal',
  size = 'md',
  className = '',
}) => {
  const px = SIZE_MAP[size];
  const [imgFailed, setImgFailed] = useState(false);

  if (variant === 'square') {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 ${className}`}
        style={{ width: px, height: px }}
      >
        {!imgFailed ? (
          <img
            src={BRAND_CONFIG.logoAssetPath}
            alt={`${BRAND_CONFIG.productName} application emblem`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain p-0.5"
          />
        ) : (
          <RupeeCandlestickSvg px={px - 6} />
        )}
      </div>
    );
  }

  if (variant === 'icon') {
    return (
      <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        <RupeeCandlestickSvg px={px} />
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap ${className}`}>
      <RupeeCandlestickSvg px={px} />
      <span className="font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 text-lg leading-none">
        {BRAND_CONFIG.productName}
      </span>
    </span>
  );
};
