import React, { useEffect, useState } from 'react';

interface CompanyBrandMeta {
  domain: string;
  monogram: string;
  bgClass: string;
}

const COMPANY_BRANDS: Record<string, CompanyBrandMeta> = {
  RELIANCE: { domain: 'ril.com', monogram: 'RIL', bgClass: 'bg-blue-700 text-white' },
  TCS: { domain: 'tcs.com', monogram: 'TCS', bgClass: 'bg-indigo-700 text-white' },
  HDFCBANK: { domain: 'hdfcbank.com', monogram: 'HB', bgClass: 'bg-blue-800 text-white' },
  INFY: { domain: 'infosys.com', monogram: 'IN', bgClass: 'bg-sky-700 text-white' },
  ICICIBANK: { domain: 'icicibank.com', monogram: 'IC', bgClass: 'bg-orange-700 text-white' },
  SBIN: { domain: 'sbi.co.in', monogram: 'SB', bgClass: 'bg-blue-600 text-white' },
  BHARTIARTL: { domain: 'airtel.in', monogram: 'AT', bgClass: 'bg-red-600 text-white' },
  LT: { domain: 'larsentoubro.com', monogram: 'L&T', bgClass: 'bg-slate-800 text-amber-300' },
  TATAMOTORS: { domain: 'tatamotors.com', monogram: 'TM', bgClass: 'bg-blue-900 text-white' },
  SUNPHARMA: { domain: 'sunpharma.com', monogram: 'SP', bgClass: 'bg-amber-600 text-white' },
  PERSISTENT: { domain: 'persistent.com', monogram: 'PS', bgClass: 'bg-orange-600 text-white' },
  KPITTECH: { domain: 'kpit.com', monogram: 'KP', bgClass: 'bg-emerald-700 text-white' },
  CDSL: { domain: 'cdslindia.com', monogram: 'CD', bgClass: 'bg-blue-700 text-white' },
  ZOMATO: { domain: 'eternal.com', monogram: 'ET', bgClass: 'bg-rose-600 text-white' },
  TATAELXSI: { domain: 'tataelxsi.com', monogram: 'TE', bgClass: 'bg-sky-800 text-white' },
  BSE: { domain: 'bseindia.com', monogram: 'BSE', bgClass: 'bg-slate-700 text-amber-300' },
  KFINTECH: { domain: 'kfintech.com', monogram: 'KF', bgClass: 'bg-teal-700 text-white' },
  NIFTY: { domain: 'nseindia.com', monogram: 'N50', bgClass: 'bg-blue-700 text-white' },
  NIFTY50: { domain: 'nseindia.com', monogram: 'N50', bgClass: 'bg-blue-700 text-white' },
  BANKNIFTY: { domain: 'nseindia.com', monogram: 'BNK', bgClass: 'bg-indigo-700 text-white' },
  FINNIFTY: { domain: 'nseindia.com', monogram: 'FIN', bgClass: 'bg-violet-700 text-white' },
  SENSEX: { domain: 'bseindia.com', monogram: 'BSX', bgClass: 'bg-amber-600 text-white' },
};

const SIZE_CLASSES = {
  xs: 'w-5 h-5 text-[8px] rounded',
  sm: 'w-6 h-6 text-[9px] rounded-md',
  md: 'w-8 h-8 text-[10px] rounded-lg',
  lg: 'w-10 h-10 text-xs rounded-xl',
};

interface CompanyLogoProps {
  symbol: string;
  companyName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  symbol,
  companyName,
  size = 'sm',
  className = '',
}) => {
  const clean = symbol.trim().toUpperCase();
  const brand = COMPANY_BRANDS[clean];
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [clean]);

  const sizeClass = SIZE_CLASSES[size];
  const fallbackText = brand?.monogram || clean.slice(0, 3);
  const fallbackBg = brand?.bgClass || 'bg-slate-700 text-white';

  if (!brand || imgFailed) {
    return (
      <span
        title={companyName || clean}
        aria-hidden="true"
        className={`inline-flex items-center justify-center font-mono font-bold tracking-tight shrink-0 select-none ${sizeClass} ${fallbackBg} ${className}`}
      >
        {fallbackText}
      </span>
    );
  }

  return (
    <span
      title={companyName || clean}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-white border border-slate-200 dark:border-slate-700 p-0.5 ${sizeClass} ${className}`}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(brand.domain)}&sz=128`}
        alt={`${companyName || clean} logo`}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain"
      />
    </span>
  );
};
