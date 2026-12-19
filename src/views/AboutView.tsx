import React from 'react';
import { BRAND_CONFIG } from '../config/brand.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';

export const AboutView: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          About {BRAND_CONFIG.productName}
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Platform mission, brand architecture, and regulatory disclosures.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-6 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <p className="text-[11px] text-slate-500">Square App Emblem</p>
            <BrandLogo variant="square" size="xl" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-slate-500">Horizontal Wordmark</p>
            <BrandLogo variant="horizontal" size="lg" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-slate-500">Icon Mark</p>
            <BrandLogo variant="icon" size="lg" />
          </div>
        </div>

        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>{BRAND_CONFIG.shortDescription}</p>
          <p className="font-medium text-slate-900 dark:text-white">
            {BRAND_CONFIG.attributionLine}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Note: {BRAND_CONFIG.productName} is a modular working product identity configured in a
            central brand registry so the public brand name, visual emblems, and regional coverage
            can evolve seamlessly.
          </p>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <strong className="text-slate-900 dark:text-white">Regulatory Disclosure:</strong>{' '}
          {BRAND_CONFIG.regulatoryDisclaimer}
        </div>
      </div>
    </div>
  );
};
