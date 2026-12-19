import { useEffect, useRef, useState } from 'react';

export interface EquityTickSnapshot {
  price: number;
  changePct: number;
  change: number;
  volume: number;
  high: number;
  low: number;
  lastDir: 'UP' | 'DOWN' | 'FLAT';
}

export interface IndexTickSnapshot {
  lastPrice: number;
  changePct: number;
  change: number;
  high: number;
  low: number;
  lastDir: 'UP' | 'DOWN' | 'FLAT';
}

export interface MarketTicksResponse {
  tickCount: number;
  lastTickAt: string;
  intervalMs: number;
  simulationRunning: boolean;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
  equities: Record<string, EquityTickSnapshot>;
  indices: Record<string, IndexTickSnapshot>;
}

/**
 * Polls the server-side continuous simulated market feed so every equity,
 * index, option, futures contract, and order book moves smoothly in sync.
 */
export function useMarketTicks(
  enabled: boolean,
  onTick: (snapshot: MarketTicksResponse) => void,
  intervalMs = 1000,
) {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const [lastTickAt, setLastTickAt] = useState<string | null>(null);
  const [tickCount, setTickCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let inFlight = false;

    const poll = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      try {
        const res = await fetch('/api/market/ticks', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data: MarketTicksResponse = await res.json();
        if (cancelled) return;
        setLastTickAt(data.lastTickAt);
        setTickCount(data.tickCount);
        onTickRef.current(data);
      } catch {
        // Ignore transient network hiccups during live polling
      } finally {
        inFlight = false;
      }
    };

    poll();
    const timer = window.setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, intervalMs]);

  return { lastTickAt, tickCount };
}
