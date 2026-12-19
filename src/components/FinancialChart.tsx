import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
} from 'lightweight-charts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useSplashRevealKey } from '../hooks/useSplashRevealKey.ts';
import type { OhlcBar } from '../types/domain.ts';

interface FinancialChartProps {
  data: OhlcBar[];
  title: string;
  subtitle?: string;
  height?: number;
  allowCandles?: boolean;
  currencyPrefix?: string;
  defaultChartType?: 'candles' | 'area';
  showVolume?: boolean;
}

type RangeKey = '1W' | '1M' | '3M' | '6M' | 'ALL';
type ChartKind = 'candles' | 'ohlc' | 'line' | 'area';
type TimeframeKey = '1D' | '1W' | '1M';
type DrawTool = 'cursor' | 'trendline' | 'hline' | 'zone';

interface ChartDrawing {
  id: string;
  tool: 'trendline' | 'hline' | 'zone';
  x1: number; // percentage 0..100
  y1: number; // percentage 0..100
  x2: number;
  y2: number;
}

function computeSma(bars: OhlcBar[], period: number): Array<number | null> {
  let sum = 0;
  return bars.map((bar, idx) => {
    sum += bar.close;
    if (idx >= period) {
      sum -= bars[idx - period]!.close;
    }
    if (idx < period - 1) return null;
    return Number((sum / period).toFixed(2));
  });
}

function computeEmaValues(values: number[], period: number): Array<number | null> {
  const k = 2 / (period + 1);
  let ema: number | null = null;
  return values.map((val, idx) => {
    if (idx < period - 1) return null;
    if (idx === period - 1) {
      ema = values.slice(0, period).reduce((acc, item) => acc + item, 0) / period;
      return Number(ema.toFixed(2));
    }
    ema = val * k + (ema ?? val) * (1 - k);
    return Number(ema.toFixed(2));
  });
}

function computeEma(bars: OhlcBar[], period: number): Array<number | null> {
  return computeEmaValues(
    bars.map((b) => b.close),
    period,
  );
}

function computeBollinger(
  bars: OhlcBar[],
  period = 20,
  mult = 2,
): Array<{ upper: number; lower: number } | null> {
  return bars.map((_, idx) => {
    if (idx < period - 1) return null;
    const slice = bars.slice(idx - period + 1, idx + 1);
    const mean = slice.reduce((a, b) => a + b.close, 0) / period;
    const variance = slice.reduce((a, b) => a + (b.close - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    return {
      upper: Number((mean + mult * std).toFixed(2)),
      lower: Number((mean - mult * std).toFixed(2)),
    };
  });
}

function computeVwap(bars: OhlcBar[]): number[] {
  let cumPV = 0;
  let cumVol = 0;
  return bars.map((b) => {
    const typical = (b.high + b.low + b.close) / 3;
    const vol = Math.max(1, b.volume || 1);
    cumPV += typical * vol;
    cumVol += vol;
    return Number((cumPV / cumVol).toFixed(2));
  });
}

function computeAtr(bars: OhlcBar[], period = 14): Array<number | null> {
  const trs = bars.map((b, i) => {
    if (i === 0) return b.high - b.low;
    const prevClose = bars[i - 1]!.close;
    return Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose));
  });
  return trs.map((_, i) => {
    if (i < period - 1) return null;
    const slice = trs.slice(i - period + 1, i + 1);
    return Number((slice.reduce((a, b) => a + b, 0) / period).toFixed(2));
  });
}

function computeSupertrend(bars: OhlcBar[], period = 10, mult = 3): Array<number | null> {
  const atr = computeAtr(bars, period);
  const result: Array<number | null> = [];
  let prevUpper = 0;
  let prevLower = 0;
  let trendUp = true;

  for (let i = 0; i < bars.length; i++) {
    const a = atr[i];
    if (a === null) {
      result.push(null);
      continue;
    }
    const b = bars[i]!;
    const hl2 = (b.high + b.low) / 2;
    const basicUpper = hl2 + mult * a;
    const basicLower = hl2 - mult * a;
    const prevClose = i > 0 ? bars[i - 1]!.close : b.close;

    const finalUpper =
      i === 0 || basicUpper < prevUpper || prevClose > prevUpper ? basicUpper : prevUpper;
    const finalLower =
      i === 0 || basicLower > prevLower || prevClose < prevLower ? basicLower : prevLower;

    if (b.close > finalUpper) trendUp = true;
    else if (b.close < finalLower) trendUp = false;

    prevUpper = finalUpper;
    prevLower = finalLower;
    result.push(Number((trendUp ? finalLower : finalUpper).toFixed(2)));
  }
  return result;
}

function computeLatestRsi(bars: OhlcBar[], period = 14): number | null {
  if (bars.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = bars.length - period; i < bars.length; i++) {
    const diff = bars[i]!.close - bars[i - 1]!.close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function computeLatestMacd(bars: OhlcBar[]): { macd: number; signal: number } | null {
  if (bars.length < 30) return null;
  const closes = bars.map((b) => b.close);
  const ema12 = computeEmaValues(closes, 12);
  const ema26 = computeEmaValues(closes, 26);
  const macdLine: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (ema12[i] !== null && ema26[i] !== null) {
      macdLine.push(Number((ema12[i]! - ema26[i]!).toFixed(2)));
    }
  }
  if (macdLine.length < 9) return null;
  const signalArr = computeEmaValues(macdLine, 9);
  const macd = macdLine[macdLine.length - 1]!;
  const signal = signalArr[signalArr.length - 1] ?? 0;
  return { macd, signal };
}

function aggregateBars(bars: OhlcBar[], tf: TimeframeKey): OhlcBar[] {
  if (tf === '1D' || bars.length === 0) return bars;
  const groupSize = tf === '1W' ? 5 : 21;
  const out: OhlcBar[] = [];
  for (let i = 0; i < bars.length; i += groupSize) {
    const chunk = bars.slice(i, i + groupSize);
    if (chunk.length === 0) continue;
    out.push({
      time: chunk[chunk.length - 1]!.time,
      open: chunk[0]!.open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1]!.close,
      volume: chunk.reduce((acc, c) => acc + c.volume, 0),
    });
  }
  return out;
}

function formatNum(value: number, prefix: string): string {
  return `${prefix}${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const FinancialChart: React.FC<FinancialChartProps> = ({
  data,
  title,
  subtitle,
  height = 340,
  allowCandles = true,
  currencyPrefix = '₹',
  defaultChartType,
  showVolume = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { resolvedTheme } = useTheme();
  const [chartType, setChartType] = useState<ChartKind>(
    defaultChartType ?? (allowCandles ? 'candles' : 'area'),
  );
  const [range, setRange] = useState<RangeKey>('3M');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('1D');
  const [showSma20, setShowSma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVwap, setShowVwap] = useState(false);
  const [showSupertrend, setShowSupertrend] = useState(false);
  const [showFib, setShowFib] = useState(false);
  const [showSR, setShowSR] = useState(false);
  const [hoveredTime, setHoveredTime] = useState<string | null>(null);
  const [drawTool, setDrawTool] = useState<DrawTool>('cursor');
  const [draftStart, setDraftStart] = useState<{ x: number; y: number } | null>(null);
  const [draftEnd, setDraftEnd] = useState<{ x: number; y: number } | null>(null);
  const storageKey = `dalalx_chart_drawings_${title.replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}`;
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const splashRevealKey = useSplashRevealKey();
  const [isChartRevealing, setIsChartRevealing] = useState(false);
  const hasBars = data.length > 0;

  useEffect(() => {
    if (!hasBars) return;
    setIsChartRevealing(false);
    let innerRaf = 0;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => {
        setIsChartRevealing(true);
      });
    });
    const doneTimer = window.setTimeout(() => {
      setIsChartRevealing(false);
    }, 1150);
    return () => {
      window.cancelAnimationFrame(outerRaf);
      window.cancelAnimationFrame(innerRaf);
      window.clearTimeout(doneTimer);
    };
  }, [splashRevealKey, title, chartType, timeframe, range, hasBars]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setDrawings(Array.isArray(parsed) ? parsed : []);
    } catch {
      setDrawings([]);
    }
    setDraftStart(null);
    setDraftEnd(null);
  }, [storageKey]);

  const persistDrawings = (next: ChartDrawing[]) => {
    setDrawings(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const getRelPoint = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
    return { x, y };
  };

  const handleDrawClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawTool === 'cursor') return;
    const pt = getRelPoint(e);
    if (drawTool === 'hline') {
      persistDrawings([
        ...drawings,
        { id: `d-${Date.now()}`, tool: 'hline', x1: 0, y1: pt.y, x2: 100, y2: pt.y },
      ]);
      return;
    }
    if (!draftStart) {
      setDraftStart(pt);
      setDraftEnd(pt);
    } else {
      persistDrawings([
        ...drawings,
        {
          id: `d-${Date.now()}`,
          tool: drawTool,
          x1: draftStart.x,
          y1: draftStart.y,
          x2: pt.x,
          y2: pt.y,
        },
      ]);
      setDraftStart(null);
      setDraftEnd(null);
    }
  };

  const resampledBars = useMemo(() => aggregateBars(data, timeframe), [data, timeframe]);

  const enrichedBars = useMemo(() => {
    if (resampledBars.length === 0) return [];
    const sma20 = computeSma(resampledBars, 20);
    const ema50 = computeEma(resampledBars, 50);
    const bb = computeBollinger(resampledBars, 20, 2);
    const vwap = computeVwap(resampledBars);
    const st = computeSupertrend(resampledBars, 10, 3);
    const atr = computeAtr(resampledBars, 14);
    return resampledBars.map((bar, index) => ({
      ...bar,
      sma20: sma20[index] ?? null,
      ema50: ema50[index] ?? null,
      bbUpper: bb[index]?.upper ?? null,
      bbLower: bb[index]?.lower ?? null,
      vwap: vwap[index] ?? null,
      supertrend: st[index] ?? null,
      atr14: atr[index] ?? null,
    }));
  }, [resampledBars]);

  const slicedData = useMemo(() => {
    if (enrichedBars.length === 0) return [];
    if (timeframe !== '1D') return enrichedBars;
    const counts: Record<RangeKey, number> = {
      '1W': 6,
      '1M': 22,
      '3M': 66,
      '6M': 130,
      ALL: enrichedBars.length,
    };
    const n = counts[range];
    return enrichedBars.slice(Math.max(0, enrichedBars.length - n));
  }, [enrichedBars, range, timeframe]);

  const activeBar = useMemo(() => {
    if (slicedData.length === 0) return null;
    if (hoveredTime) {
      const found = slicedData.find((b) => b.time === hoveredTime);
      if (found) return found;
    }
    return slicedData[slicedData.length - 1] ?? null;
  }, [slicedData, hoveredTime]);

  const rangeMetrics = useMemo(() => {
    if (slicedData.length < 2) return null;
    const first = slicedData[0]!;
    const last = slicedData[slicedData.length - 1]!;
    const changeAbs = last.close - first.open;
    const changePct = first.open > 0 ? (changeAbs / first.open) * 100 : 0;
    const periodHigh = Math.max(...slicedData.map((b) => b.high));
    const periodLow = Math.min(...slicedData.map((b) => b.low));
    const rsi14 = computeLatestRsi(slicedData, 14);
    const macdObj = computeLatestMacd(resampledBars);
    const atr14 = activeBar?.atr14 ?? null;
    return { changeAbs, changePct, periodHigh, periodLow, rsi14, macdObj, atr14 };
  }, [slicedData, resampledBars, activeBar]);

  useEffect(() => {
    if (!containerRef.current || slicedData.length === 0) return;
    const isDark = resolvedTheme === 'dark';

    const chart: IChartApi = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#0F1623' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: 'IBM Plex Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.75)' : '#F1F5F9' },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.75)' : '#F1F5F9' },
      },
      rightPriceScale: {
        borderColor: isDark ? '#1E293B' : '#E2E8F0',
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.2 : 0.06 },
      },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#E2E8F0',
        timeVisible: false,
      },
      crosshair: {
        vertLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          labelBackgroundColor: isDark ? '#1E293B' : '#0F172A',
        },
        horzLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          labelBackgroundColor: isDark ? '#1E293B' : '#0F172A',
        },
      },
    });

    const isPositiveTrend =
      slicedData.length >= 2 &&
      slicedData[slicedData.length - 1]!.close >= slicedData[0]!.open;

    let mainSeries:
      | ReturnType<IChartApi['addSeries']>
      | null = null;

    if (chartType === 'candles' && allowCandles) {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#16A34A',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#16A34A',
        wickDownColor: '#EF4444',
      });
      candleSeries.setData(
        slicedData.map((d) => ({
          time: d.time,
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
        })),
      );
      mainSeries = candleSeries;
    } else if (chartType === 'ohlc' && allowCandles) {
      const barSeries = chart.addSeries(BarSeries, {
        upColor: '#16A34A',
        downColor: '#EF4444',
      });
      barSeries.setData(
        slicedData.map((d) => ({
          time: d.time,
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
        })),
      );
      mainSeries = barSeries;
    } else if (chartType === 'line') {
      const lineSeries = chart.addSeries(LineSeries, {
        color: isPositiveTrend ? '#16A34A' : '#DC2626',
        lineWidth: 2,
      });
      lineSeries.setData(
        slicedData.map((d) => ({
          time: d.time,
          value: d.close,
        })),
      );
      mainSeries = lineSeries;
    } else {
      const lineHex = isPositiveTrend
        ? isDark
          ? '#22C55E'
          : '#16A34A'
        : isDark
          ? '#F87171'
          : '#DC2626';
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: lineHex,
        topColor: isPositiveTrend
          ? isDark
            ? 'rgba(34, 197, 94, 0.26)'
            : 'rgba(22, 163, 74, 0.20)'
          : isDark
            ? 'rgba(248, 113, 113, 0.26)'
            : 'rgba(220, 38, 38, 0.18)',
        bottomColor: isPositiveTrend
          ? 'rgba(22, 163, 74, 0.01)'
          : 'rgba(220, 38, 38, 0.01)',
        lineWidth: 2,
      });
      areaSeries.setData(
        slicedData.map((d) => ({
          time: d.time,
          value: d.close,
        })),
      );
      mainSeries = areaSeries;
    }

    if (showSma20) {
      const smaData = slicedData
        .filter((d) => d.sma20 !== null)
        .map((d) => ({ time: d.time, value: d.sma20! }));
      if (smaData.length > 0) {
        chart
          .addSeries(LineSeries, {
            color: '#F59E0B',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(smaData);
      }
    }

    if (showEma50) {
      const emaData = slicedData
        .filter((d) => d.ema50 !== null)
        .map((d) => ({ time: d.time, value: d.ema50! }));
      if (emaData.length > 0) {
        chart
          .addSeries(LineSeries, {
            color: '#0EA5E9',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(emaData);
      }
    }

    if (showBollinger) {
      const upper = slicedData
        .filter((d) => d.bbUpper !== null)
        .map((d) => ({ time: d.time, value: d.bbUpper! }));
      const lower = slicedData
        .filter((d) => d.bbLower !== null)
        .map((d) => ({ time: d.time, value: d.bbLower! }));
      if (upper.length > 0) {
        chart
          .addSeries(LineSeries, {
            color: '#8B5CF6',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(upper);
        chart
          .addSeries(LineSeries, {
            color: '#8B5CF6',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(lower);
      }
    }

    if (showVwap) {
      const vwapData = slicedData
        .filter((d) => d.vwap !== null)
        .map((d) => ({ time: d.time, value: d.vwap! }));
      if (vwapData.length > 0) {
        chart
          .addSeries(LineSeries, {
            color: '#EC4899',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(vwapData);
      }
    }

    if (showSupertrend) {
      const stData = slicedData
        .filter((d) => d.supertrend !== null)
        .map((d) => ({ time: d.time, value: d.supertrend! }));
      if (stData.length > 0) {
        chart
          .addSeries(LineSeries, {
            color: '#14B8A6',
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(stData);
      }
    }

    if (mainSeries && (showFib || showSR) && slicedData.length >= 2) {
      const hi = Math.max(...slicedData.map((b) => b.high));
      const lo = Math.min(...slicedData.map((b) => b.low));
      const diff = hi - lo;

      if (showSR && diff > 0) {
        mainSeries.createPriceLine({
          price: hi,
          color: '#EF4444',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'R1',
        });
        mainSeries.createPriceLine({
          price: lo,
          color: '#16A34A',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'S1',
        });
      }

      if (showFib && diff > 0) {
        const levels = [
          { ratio: 0.236, label: 'Fib 23.6%' },
          { ratio: 0.382, label: 'Fib 38.2%' },
          { ratio: 0.5, label: 'Fib 50%' },
          { ratio: 0.618, label: 'Fib 61.8%' },
        ];
        levels.forEach((lv) => {
          mainSeries!.createPriceLine({
            price: Number((hi - diff * lv.ratio).toFixed(2)),
            color: isDark ? '#64748B' : '#94A3B8',
            lineWidth: 1,
            lineStyle: LineStyle.SparseDotted,
            axisLabelVisible: true,
            title: lv.label,
          });
        });
      }
    }

    if (showVolume) {
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.84, bottom: 0 },
      });
      volumeSeries.setData(
        slicedData.map((d) => ({
          time: d.time,
          value: d.volume,
          color:
            d.close >= d.open
              ? isDark
                ? 'rgba(34, 197, 94, 0.34)'
                : 'rgba(22, 163, 74, 0.24)'
              : isDark
                ? 'rgba(239, 68, 68, 0.34)'
                : 'rgba(239, 68, 68, 0.24)',
        })),
      );
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'string') {
        setHoveredTime(null);
        return;
      }
      setHoveredTime(param.time);
    });

    chart.timeScale().fitContent();

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [
    slicedData,
    resolvedTheme,
    chartType,
    allowCandles,
    height,
    showSma20,
    showEma50,
    showBollinger,
    showVwap,
    showSupertrend,
    showFib,
    showSR,
    showVolume,
  ]);

  const barDeltaPct =
    activeBar && activeBar.open > 0
      ? ((activeBar.close - activeBar.open) / activeBar.open) * 100
      : 0;
  const barUp = activeBar ? activeBar.close >= activeBar.open : true;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h3>
            {rangeMetrics && (
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  rangeMetrics.changePct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {rangeMetrics.changePct >= 0 ? '+' : ''}
                {rangeMetrics.changePct.toFixed(2)}% ({timeframe === '1D' ? range : timeframe})
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {allowCandles && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              {(
                [
                  { id: 'candles', label: 'Candles' },
                  { id: 'ohlc', label: 'OHLC' },
                  { id: 'line', label: 'Line' },
                  { id: 'area', label: 'Area' },
                ] as const
              ).map((kind) => (
                <button
                  key={kind.id}
                  type="button"
                  onClick={() => setChartType(kind.id)}
                  className={`px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    chartType === kind.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {kind.label}
                </button>
              ))}
            </div>
          )}

          {/* Bar Timeframe (Daily / Weekly / Monthly) */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
            {(['1D', '1W', '1M'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2 py-1 text-[11px] font-mono font-medium rounded-md whitespace-nowrap transition-colors ${
                  timeframe === tf
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {timeframe === '1D' && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              {(['1W', '1M', '3M', '6M', 'ALL'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setRange(period)}
                  className={`px-2 py-1 text-xs font-mono font-medium rounded-md whitespace-nowrap transition-colors ${
                    range === period
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Technical Indicator Overlay Strip */}
      <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-[#0F1623] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { label: 'SMA 20', active: showSma20, onClick: () => setShowSma20((v) => !v), color: 'text-amber-600 dark:text-amber-400' },
            { label: 'EMA 50', active: showEma50, onClick: () => setShowEma50((v) => !v), color: 'text-sky-600 dark:text-sky-400' },
            { label: 'BB(20,2)', active: showBollinger, onClick: () => setShowBollinger((v) => !v), color: 'text-violet-600 dark:text-violet-400' },
            { label: 'VWAP', active: showVwap, onClick: () => setShowVwap((v) => !v), color: 'text-pink-600 dark:text-pink-400' },
            { label: 'Supertrend', active: showSupertrend, onClick: () => setShowSupertrend((v) => !v), color: 'text-teal-600 dark:text-teal-400' },
            { label: 'Fib', active: showFib, onClick: () => setShowFib((v) => !v), color: 'text-slate-700 dark:text-slate-200' },
            { label: 'S/R', active: showSR, onClick: () => setShowSR((v) => !v), color: 'text-emerald-600 dark:text-emerald-400' },
          ].map((ind) => (
            <button
              key={ind.label}
              type="button"
              onClick={ind.onClick}
              className={`px-2 py-0.5 rounded border font-semibold whitespace-nowrap transition-colors ${
                ind.active
                  ? `border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 ${ind.color}`
                  : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {ind.label}
            </button>
          ))}

          <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>

          {(
            [
              { id: 'cursor', label: 'Ptr' },
              { id: 'trendline', label: 'Trend' },
              { id: 'hline', label: 'H-Line' },
              { id: 'zone', label: 'Zone' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setDrawTool(t.id);
                setDraftStart(null);
                setDraftEnd(null);
              }}
              title={`Drawing tool: ${t.label}`}
              className={`px-2 py-0.5 rounded border font-semibold whitespace-nowrap transition-colors ${
                drawTool === t.id
                  ? 'border-blue-500/60 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
          {drawings.length > 0 && (
            <button
              type="button"
              onClick={() => persistDrawings([])}
              className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-red-600 dark:text-red-400 hover:underline"
            >
              Clear ({drawings.length})
            </button>
          )}
        </div>

        {rangeMetrics && (
          <div className="flex flex-wrap items-center gap-3 tabular-nums text-slate-500 dark:text-slate-400">
            {rangeMetrics.rsi14 !== null && (
              <span>
                RSI(14):{' '}
                <strong
                  className={
                    rangeMetrics.rsi14 >= 70
                      ? 'text-red-600 dark:text-red-400'
                      : rangeMetrics.rsi14 <= 30
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-200'
                  }
                >
                  {rangeMetrics.rsi14}
                </strong>
              </span>
            )}
            {rangeMetrics.macdObj !== null && (
              <span>
                MACD:{' '}
                <strong
                  className={
                    rangeMetrics.macdObj.macd >= rangeMetrics.macdObj.signal
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }
                >
                  {rangeMetrics.macdObj.macd.toFixed(1)}
                </strong>
              </span>
            )}
            {rangeMetrics.atr14 !== null && (
              <span>
                ATR:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {rangeMetrics.atr14.toFixed(1)}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Live Crosshair OHLCV Readout Strip */}
      {activeBar && (
        <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0B101B] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">{activeBar.time}</span>
            <span>
              O <strong className="text-slate-900 dark:text-slate-100">{formatNum(activeBar.open, currencyPrefix)}</strong>
            </span>
            <span>
              H <strong className="text-slate-900 dark:text-slate-100">{formatNum(activeBar.high, currencyPrefix)}</strong>
            </span>
            <span>
              L <strong className="text-slate-900 dark:text-slate-100">{formatNum(activeBar.low, currencyPrefix)}</strong>
            </span>
            <span>
              C{' '}
              <strong
                className={
                  barUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }
              >
                {formatNum(activeBar.close, currencyPrefix)}
              </strong>
            </span>
            <span
              className={
                barUp
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              ({barDeltaPct >= 0 ? '+' : ''}
              {barDeltaPct.toFixed(2)}%)
            </span>
            {showSma20 && activeBar.sma20 !== null && (
              <span className="text-amber-600 dark:text-amber-400">
                SMA20 {formatNum(activeBar.sma20, currencyPrefix)}
              </span>
            )}
            {showEma50 && activeBar.ema50 !== null && (
              <span className="text-sky-600 dark:text-sky-400">
                EMA50 {formatNum(activeBar.ema50, currencyPrefix)}
              </span>
            )}
            {showVwap && activeBar.vwap !== null && (
              <span className="text-pink-600 dark:text-pink-400">
                VWAP {formatNum(activeBar.vwap, currencyPrefix)}
              </span>
            )}
          </div>

          {rangeMetrics && (
            <div className="hidden md:flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <span>
                High: <strong className="text-slate-800 dark:text-slate-200">{formatNum(rangeMetrics.periodHigh, currencyPrefix)}</strong>
              </span>
              <span>
                Low: <strong className="text-slate-800 dark:text-slate-200">{formatNum(rangeMetrics.periodLow, currencyPrefix)}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {data.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center px-6 text-center"
          style={{ height }}
        >
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Historical price chart unavailable
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
            No authorized market-data provider is currently connected. Enable the Demo Reference
            Sandbox above to inspect sample OHLC candlestick charts, or configure a licensed NSE/BSE
            feed.
          </p>
        </div>
      ) : (
        <div
          className="relative w-full overflow-hidden"
          style={{ height }}
        >
          <div
            ref={containerRef}
            className={`w-full h-full ${isChartRevealing ? 'animate-dalalx-chart-reveal' : ''}`}
          />
          {isChartRevealing && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-16 -ml-16 bg-gradient-to-r from-transparent via-emerald-400/20 to-emerald-400/45 dark:via-emerald-400/18 dark:to-emerald-400/50 border-r border-emerald-500/60 dark:border-emerald-400/70 animate-dalalx-scanline"
            />
          )}
          {(drawTool !== 'cursor' || drawings.length > 0) && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              onClick={handleDrawClick}
              onMouseMove={(e) => {
                if (draftStart && drawTool !== 'cursor') {
                  setDraftEnd(getRelPoint(e));
                }
              }}
              className={`absolute inset-0 w-full h-full ${
                drawTool === 'cursor' ? 'pointer-events-none' : 'cursor-crosshair'
              }`}
            >
              {drawings.map((d) => {
                if (d.tool === 'hline') {
                  return (
                    <line
                      key={d.id}
                      x1={0}
                      y1={d.y1}
                      x2={100}
                      y2={d.y1}
                      stroke="#3B82F6"
                      strokeWidth="0.45"
                      strokeDasharray="1.5 1"
                    />
                  );
                }
                if (d.tool === 'zone') {
                  return (
                    <rect
                      key={d.id}
                      x={Math.min(d.x1, d.x2)}
                      y={Math.min(d.y1, d.y2)}
                      width={Math.abs(d.x2 - d.x1)}
                      height={Math.abs(d.y2 - d.y1)}
                      fill="rgba(59,130,246,0.16)"
                      stroke="#3B82F6"
                      strokeWidth="0.35"
                    />
                  );
                }
                return (
                  <line
                    key={d.id}
                    x1={d.x1}
                    y1={d.y1}
                    x2={d.x2}
                    y2={d.y2}
                    stroke="#F59E0B"
                    strokeWidth="0.55"
                  />
                );
              })}

              {draftStart && draftEnd && drawTool === 'trendline' && (
                <line
                  x1={draftStart.x}
                  y1={draftStart.y}
                  x2={draftEnd.x}
                  y2={draftEnd.y}
                  stroke="#F59E0B"
                  strokeWidth="0.45"
                  strokeDasharray="1 1"
                />
              )}
              {draftStart && draftEnd && drawTool === 'zone' && (
                <rect
                  x={Math.min(draftStart.x, draftEnd.x)}
                  y={Math.min(draftStart.y, draftEnd.y)}
                  width={Math.abs(draftEnd.x - draftStart.x)}
                  height={Math.abs(draftEnd.y - draftStart.y)}
                  fill="rgba(59,130,246,0.12)"
                  stroke="#3B82F6"
                  strokeWidth="0.35"
                  strokeDasharray="1 1"
                />
              )}
            </svg>
          )}
        </div>
      )}
    </div>
  );
};
