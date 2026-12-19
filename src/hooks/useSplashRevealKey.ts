import { useEffect, useState } from 'react';

declare global {
  interface Window {
    __dalalxSplashDone?: boolean;
  }
}

export const SPLASH_DONE_EVENT = 'dalalx:splash-done';

export function useSplashRevealKey(): number {
  const [revealKey, setRevealKey] = useState<number>(() =>
    typeof window !== 'undefined' && window.__dalalxSplashDone ? 1 : 0,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.__dalalxSplashDone) {
      setRevealKey((prev) => (prev === 0 ? 1 : prev));
      return;
    }
    const handleDone = () => {
      setRevealKey((prev) => prev + 1);
    };
    window.addEventListener(SPLASH_DONE_EVENT, handleDone);
    return () => {
      window.removeEventListener(SPLASH_DONE_EVENT, handleDone);
    };
  }, []);

  return revealKey;
}
