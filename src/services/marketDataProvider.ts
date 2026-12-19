export type DataFreshness =
  | 'LIVE'
  | 'DELAYED'
  | 'HISTORICAL'
  | 'DEMO_SANDBOX'
  | 'UNAVAILABLE';

export interface MarketProviderStatus {
  configured: boolean;
  providerName: string;
  dataFreshness: DataFreshness;
  cacheEntries: number;
  rateLimitRemaining: number;
  lastCheckedAt: string;
  message: string;
}

export interface IndexSummary {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  description: string;
  constituentsCount: number;
  lastPrice: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  prevClose: number | null;
  dataQuality: DataFreshness;
  source: string;
  asOf: string;
  constituents: string[];
}

export interface OhlcBar {
  time: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockFinancials {
  peRatio: number | null;
  pbRatio: number | null;
  eps: number | null;
  roePercent: number | null;
  rocePercent: number | null;
  debtToEquity: number | null;
  dividendYieldPercent: number | null;
  revenueHistoryCr: Array<{ fiscalYear: string; revenue: number | null; netProfit: number | null }>;
  balanceSheetSummary: {
    totalAssetsCr: number | null;
    totalLiabilitiesCr: number | null;
    shareholdersEquityCr: number | null;
    totalDebtCr: number | null;
  };
  cashFlowSummary: {
    operatingCashFlowCr: number | null;
    investingCashFlowCr: number | null;
    financingCashFlowCr: number | null;
    freeCashFlowCr: number | null;
  };
  source: string;
  asOf: string;
}

export interface IndianStockRecord {
  symbol: string;
  bseCode: string;
  companyName: string;
  exchanges: Array<'NSE' | 'BSE'>;
  sector: string;
  industry: string;
  marketCapCategory: 'Large Cap' | 'Mid Cap' | 'Small Cap';
  marketCapCr: number | null;
  overview: string;
  headquarters: string;
  isin: string;
  // Price fields are null unless sandbox mode is explicitly active or a licensed provider is connected
  lastPrice: number | null;
  change: number | null;
  changePercent: number | null;
  volume: number | null;
  week52High: number | null;
  week52Low: number | null;
  dataQuality: DataFreshness;
  source: string;
  asOf: string;
  financials: StockFinancials | null;
}

export interface MarketNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  category: 'Market' | 'Company' | 'Corporate' | 'Earnings' | 'Economic' | 'Sector';
  sector?: string;
  relatedSymbols: string[];
  url: string;
}

export interface MarketEventItem {
  id: string;
  title: string;
  eventDate: string;
  category: 'RBI Policy' | 'Macro Release' | 'Earnings' | 'Corporate Action' | 'Exchange Holiday';
  impact: 'High' | 'Medium' | 'Low';
  relatedSymbol?: string;
  description: string;
  source: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const providerCache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 60_000;

function getCached<T>(key: string): T | null {
  const entry = providerCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    providerCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T): void {
  providerCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

// Deterministic historical OHLC generator ONLY used for clearly labeled Demo Sandbox reference charts
function buildReferenceHistory(basePrice: number, seedOffset: number, days = 120): OhlcBar[] {
  const bars: OhlcBar[] = [];
  let price = basePrice * 0.88;
  const endDate = new Date('2026-12-17T00:00:00Z');
  let seed = seedOffset + 1337;

  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = days; i >= 0; i--) {
    const d = new Date(endDate);
    d.setUTCDate(endDate.getUTCDate() - i);
    const dayOfWeek = d.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    const drift = (basePrice - price) * 0.025;
    const shock = (nextRand() - 0.485) * (basePrice * 0.022);
    const open = Number(price.toFixed(2));
    const close = Number(Math.max(10, price + drift + shock).toFixed(2));
    const high = Number((Math.max(open, close) * (1 + nextRand() * 0.012)).toFixed(2));
    const low = Number((Math.min(open, close) * (1 - nextRand() * 0.012)).toFixed(2));
    const volume = Math.round(850_000 + nextRand() * 4_200_000);

    bars.push({
      time: d.toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume,
    });
    price = close;
  }
  return bars;
}

const REFERENCE_SNAPSHOT_DATE = '2026-12-17 15:30 IST (Demo Reference Snapshot)';

const MASTER_INDIAN_EQUITIES: Array<{
  symbol: string;
  bseCode: string;
  companyName: string;
  exchanges: Array<'NSE' | 'BSE'>;
  sector: string;
  industry: string;
  marketCapCategory: 'Large Cap' | 'Mid Cap' | 'Small Cap';
  marketCapCr: number;
  overview: string;
  headquarters: string;
  isin: string;
  demoPrice: number;
  demoChangePct: number;
  demoVolume: number;
  demo52High: number;
  demo52Low: number;
  demoFinancials: StockFinancials;
}> = [
  {
    symbol: 'RELIANCE',
    bseCode: '500325',
    companyName: 'Reliance Industries Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Energy & Conglomerate',
    industry: 'Oil, Gas, Retail & Digital Services',
    marketCapCategory: 'Large Cap',
    marketCapCr: 1945200,
    overview:
      'Diversified Indian conglomerate operating across hydrocarbon refining, petrochemicals, Jio digital services, Reliance Retail, and new energy.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE002A01018',
    demoPrice: 1284.5,
    demoChangePct: 1.42,
    demoVolume: 8421500,
    demo52High: 1608.8,
    demo52Low: 1217.0,
    demoFinancials: {
      peRatio: 26.8,
      pbRatio: 2.34,
      eps: 47.92,
      roePercent: 9.2,
      rocePercent: 10.1,
      debtToEquity: 0.41,
      dividendYieldPercent: 0.39,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 877835, netProfit: 66702 },
        { fiscalYear: 'FY24', revenue: 901064, netProfit: 69621 },
        { fiscalYear: 'FY25', revenue: 964693, netProfit: 74088 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 1755048,
        totalLiabilitiesCr: 824110,
        shareholdersEquityCr: 793481,
        totalDebtCr: 324622,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 158788,
        investingCashFlowCr: -114301,
        financingCashFlowCr: -16645,
        freeCashFlowCr: 44487,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'TCS',
    bseCode: '532540',
    companyName: 'Tata Consultancy Services Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Information Technology',
    industry: 'IT Consulting & Software Services',
    marketCapCategory: 'Large Cap',
    marketCapCr: 1488900,
    overview:
      'Global IT services, consulting, and business solutions organization headquartered in Mumbai, serving BFSI, retail, and enterprise transformation clients.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE467B01029',
    demoPrice: 4118.25,
    demoChangePct: 0.88,
    demoVolume: 2145900,
    demo52High: 4592.25,
    demo52Low: 3591.5,
    demoFinancials: {
      peRatio: 30.4,
      pbRatio: 14.9,
      eps: 135.46,
      roePercent: 51.2,
      rocePercent: 64.3,
      debtToEquity: 0.08,
      dividendYieldPercent: 1.41,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 225458, netProfit: 42147 },
        { fiscalYear: 'FY24', revenue: 240893, netProfit: 45908 },
        { fiscalYear: 'FY25', revenue: 255324, netProfit: 48553 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 146449,
        totalLiabilitiesCr: 55960,
        shareholdersEquityCr: 90489,
        totalDebtCr: 8021,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 44338,
        investingCashFlowCr: -6024,
        financingCashFlowCr: -39515,
        freeCashFlowCr: 41664,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'HDFCBANK',
    bseCode: '500180',
    companyName: 'HDFC Bank Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Private Sector Banking',
    marketCapCategory: 'Large Cap',
    marketCapCr: 1372400,
    overview:
      'India’s largest private sector bank by assets following the HDFC Ltd. merger, spanning retail banking, wholesale lending, and treasury operations.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE040A01034',
    demoPrice: 1798.4,
    demoChangePct: -0.64,
    demoVolume: 14820400,
    demo52High: 1880.0,
    demo52Low: 1363.55,
    demoFinancials: {
      peRatio: 20.1,
      pbRatio: 2.95,
      eps: 89.47,
      roePercent: 16.4,
      rocePercent: null, // Intentionally unavailable for banking metric specificity
      debtToEquity: null,
      dividendYieldPercent: 1.08,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 192800, netProfit: 45997 },
        { fiscalYear: 'FY24', revenue: 342632, netProfit: 64062 },
        { fiscalYear: 'FY25', revenue: 382910, netProfit: 69120 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 3617623,
        totalLiabilitiesCr: 3161228,
        shareholdersEquityCr: 456395,
        totalDebtCr: null,
      },
      cashFlowSummary: {
        operatingCashFlowCr: null,
        investingCashFlowCr: null,
        financingCashFlowCr: null,
        freeCashFlowCr: null,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'INFY',
    bseCode: '500209',
    companyName: 'Infosys Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Information Technology',
    industry: 'IT Consulting & Digital Transformation',
    marketCapCategory: 'Large Cap',
    marketCapCr: 794100,
    overview:
      'Next-generation digital services and consulting enterprise headquartered in Bengaluru, serving global Fortune 500 enterprises across cloud and AI.',
    headquarters: 'Bengaluru, Karnataka',
    isin: 'INE009A01021',
    demoPrice: 1914.6,
    demoChangePct: 1.95,
    demoVolume: 6428900,
    demo52High: 1991.45,
    demo52Low: 1358.35,
    demoFinancials: {
      peRatio: 28.9,
      pbRatio: 8.6,
      eps: 66.25,
      roePercent: 31.8,
      rocePercent: 40.4,
      debtToEquity: 0.09,
      dividendYieldPercent: 1.98,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 146767, netProfit: 24095 },
        { fiscalYear: 'FY24', revenue: 153670, netProfit: 26233 },
        { fiscalYear: 'FY25', revenue: 162990, netProfit: 27480 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 137814,
        totalLiabilitiesCr: 49700,
        shareholdersEquityCr: 88114,
        totalDebtCr: 8359,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 25210,
        investingCashFlowCr: -5009,
        financingCashFlowCr: -17504,
        freeCashFlowCr: 23010,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'ICICIBANK',
    bseCode: '532174',
    companyName: 'ICICI Bank Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Private Sector Banking',
    marketCapCategory: 'Large Cap',
    marketCapCr: 912500,
    overview:
      'Leading Indian private bank offering retail, SME, and corporate banking services alongside insurance and asset management subsidiaries.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE090A01021',
    demoPrice: 1296.8,
    demoChangePct: 0.52,
    demoVolume: 11204100,
    demo52High: 1362.35,
    demo52Low: 985.5,
    demoFinancials: {
      peRatio: 19.4,
      pbRatio: 3.45,
      eps: 66.85,
      roePercent: 18.7,
      rocePercent: null,
      debtToEquity: null,
      dividendYieldPercent: 0.77,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 121066, netProfit: 34037 },
        { fiscalYear: 'FY24', revenue: 159516, netProfit: 44256 },
        { fiscalYear: 'FY25', revenue: 179120, netProfit: 48910 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 2364063,
        totalLiabilitiesCr: 2107900,
        shareholdersEquityCr: 256163,
        totalDebtCr: null,
      },
      cashFlowSummary: {
        operatingCashFlowCr: null,
        investingCashFlowCr: null,
        financingCashFlowCr: null,
        freeCashFlowCr: null,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'SBIN',
    bseCode: '500112',
    companyName: 'State Bank of India',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Public Sector Banking',
    marketCapCategory: 'Large Cap',
    marketCapCr: 744800,
    overview:
      'India’s largest public sector banking and financial services institution with extensive domestic branch coverage and digital YONO platform.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE062A01020',
    demoPrice: 834.15,
    demoChangePct: -1.18,
    demoVolume: 16930000,
    demo52High: 912.0,
    demo52Low: 600.65,
    demoFinancials: {
      peRatio: 10.9,
      pbRatio: 1.78,
      eps: 76.53,
      roePercent: 18.2,
      rocePercent: null,
      debtToEquity: null,
      dividendYieldPercent: 1.64,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 350844, netProfit: 55648 },
        { fiscalYear: 'FY24', revenue: 439188, netProfit: 67085 },
        { fiscalYear: 'FY25', revenue: 472410, netProfit: 71800 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 6179694,
        totalLiabilitiesCr: 5782000,
        shareholdersEquityCr: 397694,
        totalDebtCr: null,
      },
      cashFlowSummary: {
        operatingCashFlowCr: null,
        investingCashFlowCr: null,
        financingCashFlowCr: null,
        freeCashFlowCr: null,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'BHARTIARTL',
    bseCode: '532454',
    companyName: 'Bharti Airtel Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Telecommunication',
    industry: 'Wireless & Enterprise Telecom',
    marketCapCategory: 'Large Cap',
    marketCapCr: 941600,
    overview:
      'Integrated telecommunications provider operating 5G/4G mobile networks, broadband, DTH, and enterprise connectivity across India and Africa.',
    headquarters: 'New Delhi',
    isin: 'INE397D01024',
    demoPrice: 1652.75,
    demoChangePct: 2.18,
    demoVolume: 5112000,
    demo52High: 1779.0,
    demo52Low: 989.65,
    demoFinancials: {
      peRatio: 54.2,
      pbRatio: 9.8,
      eps: 30.49,
      roePercent: 16.9,
      rocePercent: 13.8,
      debtToEquity: 1.92,
      dividendYieldPercent: 0.48,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 139144, netProfit: 8346 },
        { fiscalYear: 'FY24', revenue: 149982, netProfit: 7467 },
        { fiscalYear: 'FY25', revenue: 164800, netProfit: 17320 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 444532,
        totalLiabilitiesCr: 343700,
        shareholdersEquityCr: 100832,
        totalDebtCr: 215592,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 78898,
        investingCashFlowCr: -50141,
        financingCashFlowCr: -26510,
        freeCashFlowCr: 28757,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'LT',
    bseCode: '500510',
    companyName: 'Larsen & Toubro Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Infrastructure & Capital Goods',
    industry: 'Engineering, Procurement & Construction',
    marketCapCategory: 'Large Cap',
    marketCapCr: 498200,
    overview:
      'Indian multinational conglomerate focused on EPC infrastructure projects, defence engineering, power transmission, and IT services.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE018A01030',
    demoPrice: 3624.0,
    demoChangePct: -0.92,
    demoVolume: 2380400,
    demo52High: 3963.5,
    demo52Low: 3175.0,
    demoFinancials: {
      peRatio: 36.1,
      pbRatio: 5.5,
      eps: 100.38,
      roePercent: 15.8,
      rocePercent: 14.2,
      debtToEquity: 1.24,
      dividendYieldPercent: 0.77,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 183341, netProfit: 10471 },
        { fiscalYear: 'FY24', revenue: 221113, netProfit: 13059 },
        { fiscalYear: 'FY25', revenue: 249120, netProfit: 14510 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 339647,
        totalLiabilitiesCr: 253288,
        shareholdersEquityCr: 86359,
        totalDebtCr: 114040,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 18266,
        investingCashFlowCr: -7311,
        financingCashFlowCr: -12932,
        freeCashFlowCr: 13910,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'TATAMOTORS',
    bseCode: '500570',
    companyName: 'Tata Motors Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Automobile',
    industry: 'Passenger, EV & Commercial Vehicles',
    marketCapCategory: 'Large Cap',
    marketCapCr: 292500,
    overview:
      'Leading Indian automotive manufacturer producing passenger EVs, commercial trucks, and luxury vehicles through Jaguar Land Rover.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE155A01022',
    demoPrice: 794.3,
    demoChangePct: -2.14,
    demoVolume: 18420100,
    demo52High: 1179.0,
    demo52Low: 765.2,
    demoFinancials: {
      peRatio: 9.2,
      pbRatio: 3.1,
      eps: 86.34,
      roePercent: 34.5,
      rocePercent: 21.6,
      debtToEquity: 0.98,
      dividendYieldPercent: 0.75,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 345967, netProfit: 2414 },
        { fiscalYear: 'FY24', revenue: 437928, netProfit: 31399 },
        { fiscalYear: 'FY25', revenue: 448110, netProfit: 29820 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 369521,
        totalLiabilitiesCr: 284603,
        shareholdersEquityCr: 84918,
        totalDebtCr: 98500,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 67915,
        investingCashFlowCr: -22782,
        financingCashFlowCr: -37005,
        freeCashFlowCr: 36800,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'SUNPHARMA',
    bseCode: '524715',
    companyName: 'Sun Pharmaceutical Industries Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Healthcare & Pharma',
    industry: 'Specialty & Generic Pharmaceuticals',
    marketCapCategory: 'Large Cap',
    marketCapCr: 439800,
    overview:
      'India’s largest pharmaceutical company with specialty dermatology, ophthalmology, and generic formulations across global markets.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE044A01036',
    demoPrice: 1833.4,
    demoChangePct: 1.15,
    demoVolume: 1945000,
    demo52High: 1960.35,
    demo52Low: 1208.6,
    demoFinancials: {
      peRatio: 40.2,
      pbRatio: 6.7,
      eps: 45.6,
      roePercent: 16.4,
      rocePercent: 19.1,
      debtToEquity: 0.05,
      dividendYieldPercent: 0.74,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 43886, netProfit: 8474 },
        { fiscalYear: 'FY24', revenue: 48497, netProfit: 9576 },
        { fiscalYear: 'FY25', revenue: 52640, netProfit: 10940 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 85399,
        totalLiabilitiesCr: 21733,
        shareholdersEquityCr: 63666,
        totalDebtCr: 3274,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 12134,
        investingCashFlowCr: -7410,
        financingCashFlowCr: -4402,
        freeCashFlowCr: 9810,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'PERSISTENT',
    bseCode: '533179',
    companyName: 'Persistent Systems Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Information Technology',
    industry: 'Digital Product Engineering',
    marketCapCategory: 'Mid Cap',
    marketCapCr: 93800,
    overview:
      'Mid-cap digital engineering and enterprise modernization firm specializing in cloud-native software, data platforms, and AI engineering.',
    headquarters: 'Pune, Maharashtra',
    isin: 'INE262H01021',
    demoPrice: 6124.0,
    demoChangePct: 3.12,
    demoVolume: 1120400,
    demo52High: 6410.0,
    demo52Low: 3232.0,
    demoFinancials: {
      peRatio: 71.5,
      pbRatio: 18.2,
      eps: 85.65,
      roePercent: 26.4,
      rocePercent: 32.1,
      debtToEquity: 0.04,
      dividendYieldPercent: 0.42,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 8351, netProfit: 921 },
        { fiscalYear: 'FY24', revenue: 9822, netProfit: 1093 },
        { fiscalYear: 'FY25', revenue: 11840, netProfit: 1335 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 7368,
        totalLiabilitiesCr: 2410,
        shareholdersEquityCr: 4958,
        totalDebtCr: 218,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 1384,
        investingCashFlowCr: -512,
        financingCashFlowCr: -504,
        freeCashFlowCr: 1120,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'KPITTECH',
    bseCode: '542651',
    companyName: 'KPIT Technologies Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Information Technology',
    industry: 'Automotive Embedded Software',
    marketCapCategory: 'Mid Cap',
    marketCapCr: 39600,
    overview:
      'Specialized automotive software engineering partner building autonomous driving, electric powertrain, and connected vehicle stacks for global OEMs.',
    headquarters: 'Pune, Maharashtra',
    isin: 'INE04I401011',
    demoPrice: 1445.8,
    demoChangePct: -1.65,
    demoVolume: 1840200,
    demo52High: 1928.7,
    demo52Low: 1295.0,
    demoFinancials: {
      peRatio: 52.1,
      pbRatio: 16.4,
      eps: 27.75,
      roePercent: 31.4,
      rocePercent: 39.2,
      debtToEquity: 0.11,
      dividendYieldPercent: 0.46,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 3365, netProfit: 381 },
        { fiscalYear: 'FY24', revenue: 4872, netProfit: 594 },
        { fiscalYear: 'FY25', revenue: 5890, netProfit: 758 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 3905,
        totalLiabilitiesCr: 1712,
        shareholdersEquityCr: 2193,
        totalDebtCr: 265,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 1094,
        investingCashFlowCr: -395,
        financingCashFlowCr: -242,
        freeCashFlowCr: 890,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'CDSL',
    bseCode: '540673',
    companyName: 'Central Depository Services (India) Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Capital Markets Infrastructure',
    marketCapCategory: 'Mid Cap',
    marketCapCr: 35800,
    overview:
      'SEBI-regulated securities depository facilitating demat account holding, e-voting, and electronic settlement across Indian capital markets.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE736A01011',
    demoPrice: 1712.5,
    demoChangePct: 2.64,
    demoVolume: 3420900,
    demo52High: 1989.8,
    demo52Low: 812.0,
    demoFinancials: {
      peRatio: 64.8,
      pbRatio: 22.1,
      eps: 26.42,
      roePercent: 30.8,
      rocePercent: 39.6,
      debtToEquity: 0.0,
      dividendYieldPercent: 0.64,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 555, netProfit: 276 },
        { fiscalYear: 'FY24', revenue: 812, netProfit: 420 },
        { fiscalYear: 'FY25', revenue: 1120, netProfit: 552 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 1842,
        totalLiabilitiesCr: 378,
        shareholdersEquityCr: 1464,
        totalDebtCr: 0,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 455,
        investingCashFlowCr: -214,
        financingCashFlowCr: -175,
        freeCashFlowCr: 395,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'ZOMATO',
    bseCode: '543320',
    companyName: 'Eternal Limited (Zomato)',
    exchanges: ['NSE', 'BSE'],
    sector: 'Consumer Services',
    industry: 'Food Delivery & Quick Commerce',
    marketCapCategory: 'Large Cap',
    marketCapCr: 256400,
    overview:
      'Consumer technology platform operating online food delivery, Blinkit quick-commerce dark stores, and B2B restaurant supply Hyperpure.',
    headquarters: 'Gurugram, Haryana',
    isin: 'INE758T01015',
    demoPrice: 282.4,
    demoChangePct: -0.42,
    demoVolume: 28420000,
    demo52High: 304.7,
    demo52Low: 121.4,
    demoFinancials: {
      peRatio: 245.0,
      pbRatio: 11.4,
      eps: 1.15,
      roePercent: 3.1,
      rocePercent: 3.8,
      debtToEquity: 0.03,
      dividendYieldPercent: 0.0,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 7079, netProfit: -971 },
        { fiscalYear: 'FY24', revenue: 12114, netProfit: 351 },
        { fiscalYear: 'FY25', revenue: 18920, netProfit: 1020 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 23356,
        totalLiabilitiesCr: 2943,
        shareholdersEquityCr: 20413,
        totalDebtCr: 749,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 646,
        investingCashFlowCr: -214,
        financingCashFlowCr: -182,
        freeCashFlowCr: 430,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'TATAELXSI',
    bseCode: '500408',
    companyName: 'Tata Elxsi Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Information Technology',
    industry: 'Design & Embedded Engineering',
    marketCapCategory: 'Mid Cap',
    marketCapCr: 44100,
    overview:
      'Design and technology services provider serving automotive electronics, broadcast media, and medical device engineering worldwide.',
    headquarters: 'Bengaluru, Karnataka',
    isin: 'INE670A01012',
    demoPrice: 7085.0,
    demoChangePct: 0.45,
    demoVolume: 412000,
    demo52High: 9080.0,
    demo52Low: 6415.0,
    demoFinancials: {
      peRatio: 54.8,
      pbRatio: 17.5,
      eps: 129.28,
      roePercent: 32.1,
      rocePercent: 40.8,
      debtToEquity: 0.08,
      dividendYieldPercent: 0.99,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 3145, netProfit: 755 },
        { fiscalYear: 'FY24', revenue: 3552, netProfit: 792 },
        { fiscalYear: 'FY25', revenue: 3780, netProfit: 805 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 3042,
        totalLiabilitiesCr: 536,
        shareholdersEquityCr: 2506,
        totalDebtCr: 204,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 842,
        investingCashFlowCr: -201,
        financingCashFlowCr: -441,
        freeCashFlowCr: 740,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'BSE',
    bseCode: '500116',
    companyName: 'BSE Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Stock Exchange Infrastructure',
    marketCapCategory: 'Mid Cap',
    marketCapCr: 72400,
    overview:
      'Asia’s oldest stock exchange operator providing cash equities, equity derivatives, mutual fund StAR MF distribution, and listing services.',
    headquarters: 'Mumbai, Maharashtra',
    isin: 'INE118H01025',
    demoPrice: 5340.0,
    demoChangePct: 4.18,
    demoVolume: 2910400,
    demo52High: 5690.0,
    demo52Low: 1941.0,
    demoFinancials: {
      peRatio: 74.2,
      pbRatio: 19.6,
      eps: 71.96,
      roePercent: 25.4,
      rocePercent: 32.8,
      debtToEquity: 0.0,
      dividendYieldPercent: 0.28,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 815, netProfit: 221 },
        { fiscalYear: 'FY24', revenue: 1390, netProfit: 404 },
        { fiscalYear: 'FY25', revenue: 2410, netProfit: 975 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 7210,
        totalLiabilitiesCr: 3510,
        shareholdersEquityCr: 3700,
        totalDebtCr: 0,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 910,
        investingCashFlowCr: -310,
        financingCashFlowCr: -205,
        freeCashFlowCr: 820,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
  {
    symbol: 'KFINTECH',
    bseCode: '543720',
    companyName: 'KFin Technologies Limited',
    exchanges: ['NSE', 'BSE'],
    sector: 'Financial Services',
    industry: 'Registrar & Capital Market Tech',
    marketCapCategory: 'Small Cap',
    marketCapCr: 21800,
    overview:
      'Technology-driven financial services platform providing investor servicing, RTA infrastructure for mutual funds, and issuer corporate services.',
    headquarters: 'Hyderabad, Telangana',
    isin: 'INE138Y01010',
    demoPrice: 1268.4,
    demoChangePct: 1.72,
    demoVolume: 1412000,
    demo52High: 1420.0,
    demo52Low: 545.0,
    demoFinancials: {
      peRatio: 68.4,
      pbRatio: 16.8,
      eps: 18.54,
      roePercent: 24.5,
      rocePercent: 31.2,
      debtToEquity: 0.02,
      dividendYieldPercent: 0.45,
      revenueHistoryCr: [
        { fiscalYear: 'FY23', revenue: 720, netProfit: 195 },
        { fiscalYear: 'FY24', revenue: 837, netProfit: 246 },
        { fiscalYear: 'FY25', revenue: 1090, netProfit: 318 },
      ],
      balanceSheetSummary: {
        totalAssetsCr: 1520,
        totalLiabilitiesCr: 224,
        shareholdersEquityCr: 1296,
        totalDebtCr: 28,
      },
      cashFlowSummary: {
        operatingCashFlowCr: 342,
        investingCashFlowCr: -110,
        financingCashFlowCr: -98,
        freeCashFlowCr: 295,
      },
      source: 'Demo Reference Financial Dataset',
      asOf: 'FY25 Reference Snapshot',
    },
  },
];

const MASTER_INDICES = [
  {
    symbol: 'NIFTY50',
    name: 'NIFTY 50',
    exchange: 'NSE' as const,
    description:
      'Flagship benchmark index of the National Stock Exchange representing the weighted average of 50 of the largest Indian companies across 13 sectors.',
    constituentsCount: 50,
    demoLast: 24385.6,
    demoChangePct: 0.64,
    demoOpen: 24260.0,
    demoHigh: 24432.15,
    demoLow: 24218.4,
    demoPrevClose: 24230.5,
    constituents: [
      'HDFCBANK',
      'RELIANCE',
      'ICICIBANK',
      'INFY',
      'TCS',
      'BHARTIARTL',
      'LT',
      'SBIN',
      'SUNPHARMA',
      'TATAMOTORS',
    ],
  },
  {
    symbol: 'SENSEX',
    name: 'BSE SENSEX',
    exchange: 'BSE' as const,
    description:
      'Free-float market-weighted benchmark stock market index of 30 well-established and financially sound companies listed on the Bombay Stock Exchange.',
    constituentsCount: 30,
    demoLast: 80412.85,
    demoChangePct: 0.58,
    demoOpen: 80010.0,
    demoHigh: 80580.4,
    demoLow: 79910.2,
    demoPrevClose: 79949.1,
    constituents: ['HDFCBANK', 'RELIANCE', 'ICICIBANK', 'INFY', 'TCS', 'LT', 'BHARTIARTL', 'SBIN'],
  },
  {
    symbol: 'BANKNIFTY',
    name: 'NIFTY BANK',
    exchange: 'NSE' as const,
    description:
      'Benchmark sectoral index tracking the 12 most liquid and large-capitalized Indian banking stocks traded on the NSE.',
    constituentsCount: 12,
    demoLast: 52140.25,
    demoChangePct: -0.31,
    demoOpen: 52320.0,
    demoHigh: 52490.0,
    demoLow: 51980.1,
    demoPrevClose: 52302.4,
    constituents: ['HDFCBANK', 'ICICIBANK', 'SBIN'],
  },
  {
    symbol: 'NIFTYIT',
    name: 'NIFTY IT',
    exchange: 'NSE' as const,
    description:
      'Tracks the market performance of Indian Information Technology companies deriving global software, cloud, and consulting revenues.',
    constituentsCount: 10,
    demoLast: 43812.9,
    demoChangePct: 1.48,
    demoOpen: 43240.0,
    demoHigh: 43915.0,
    demoLow: 43190.5,
    demoPrevClose: 43173.85,
    constituents: ['TCS', 'INFY', 'PERSISTENT', 'TATAELXSI'],
  },
  {
    symbol: 'NIFTYMIDCAP100',
    name: 'NIFTY MIDCAP 100',
    exchange: 'NSE' as const,
    description:
      'Captures the movement of the mid-capitalization segment of the NSE equity market across 100 growth-stage Indian companies.',
    constituentsCount: 100,
    demoLast: 57920.4,
    demoChangePct: 0.92,
    demoOpen: 57450.0,
    demoHigh: 58065.0,
    demoLow: 57390.0,
    demoPrevClose: 57392.4,
    constituents: ['PERSISTENT', 'KPITTECH', 'CDSL', 'BSE', 'TATAELXSI'],
  },
];

const NEWS_CATALOG: MarketNewsItem[] = [
  {
    id: 'rbi-policy-liquidity-review',
    title: 'RBI Monetary Policy Committee reviews domestic liquidity framework and CPI inflation path',
    summary:
      'Official Monetary Policy Committee statement outlines repo rate stance, banking system liquidity tools, and FY27 GDP projections.',
    source: 'Reserve Bank of India (Official Press Releases)',
    publishedAt: '2026-12-17',
    category: 'Economic',
    relatedSymbols: ['HDFCBANK', 'ICICIBANK', 'SBIN'],
    url: 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx',
  },
  {
    id: 'nse-market-turnover-report',
    title: 'NSE publishes monthly equity derivatives and cash market turnover statistics',
    summary:
      'Exchange market summary highlights institutional FII/DII participation volumes and sectoral turnover distribution across Nifty 500.',
    source: 'National Stock Exchange of India',
    publishedAt: '2026-12-16',
    category: 'Market',
    relatedSymbols: ['CDSL', 'BSE'],
    url: 'https://www.nseindia.com/market-data',
  },
  {
    id: 'sebi-retail-investor-circular',
    title: 'SEBI issues updated disclosure norms for corporate announcements and quarterly filing timelines',
    summary:
      'Regulatory circular standardizes XBRL filing disclosures for listed entities across NSE and BSE to improve retail research transparency.',
    source: 'Securities and Exchange Board of India (SEBI)',
    publishedAt: '2026-12-15',
    category: 'Corporate',
    relatedSymbols: ['RELIANCE', 'TCS', 'INFY'],
    url: 'https://www.sebi.gov.in/legal/circulars.html',
  },
  {
    id: 'it-sector-q3-deal-pipeline',
    title: 'Indian IT services sector prepares for Q3 FY27 earnings commentary on US BFSI spending',
    summary:
      'Sector preview notes focus on constant-currency revenue guidance, AI cloud migration deal TCV, and operating margin stability.',
    source: 'BSE Corporate Filings Archive',
    publishedAt: '2026-12-14',
    category: 'Sector',
    sector: 'Information Technology',
    relatedSymbols: ['TCS', 'INFY', 'PERSISTENT', 'TATAELXSI'],
    url: 'https://www.bseindia.com/corporates/ann.html',
  },
  {
    id: 'auto-ev-monthly-dispatch',
    title: 'SIAM releases monthly domestic passenger vehicle and EV wholesale dispatch figures',
    summary:
      'Industry volume summary compares year-on-year SUV demand, fleet electrification adoption, and commercial vehicle freight cycles.',
    source: 'Society of Indian Automobile Manufacturers',
    publishedAt: '2026-12-12',
    category: 'Sector',
    sector: 'Automobile',
    relatedSymbols: ['TATAMOTORS', 'KPITTECH'],
    url: 'https://www.siam.in/statistics.aspx',
  },
];

const UPCOMING_EVENTS: MarketEventItem[] = [
  {
    id: 'evt-q3-earnings-it',
    title: 'TCS & Infosys Q3 FY27 Financial Results Window',
    eventDate: '2027-01-09',
    category: 'Earnings',
    impact: 'High',
    relatedSymbol: 'TCS',
    description: 'Scheduled quarterly board meetings for audited Q3 financial results and interim dividend review.',
    source: 'NSE Corporate Calendar',
  },
  {
    id: 'evt-cpi-india',
    title: 'India CPI Inflation & IIP Industrial Output Release',
    eventDate: '2027-01-12',
    category: 'Macro Release',
    impact: 'High',
    description: 'Ministry of Statistics and Programme Implementation (MoSPI) monthly inflation and manufacturing index release.',
    source: 'MoSPI Official Calendar',
  },
  {
    id: 'evt-union-budget',
    title: 'Union Budget 2027–28 Presentation',
    eventDate: '2027-02-01',
    category: 'Macro Release',
    impact: 'High',
    description: 'Annual fiscal deficit targets, infrastructure capex outlay, and capital markets taxation announcements.',
    source: 'Ministry of Finance, Govt. of India',
  },
  {
    id: 'evt-rbi-mpc-feb',
    title: 'RBI Monetary Policy Committee (MPC) Rate Decision',
    eventDate: '2027-02-06',
    category: 'RBI Policy',
    impact: 'High',
    relatedSymbol: 'HDFCBANK',
    description: 'Bi-monthly RBI repo rate decision and macroeconomic outlook briefing.',
    source: 'Reserve Bank of India',
  },
  {
    id: 'evt-nse-republic-day',
    title: 'NSE & BSE Trading Holiday — Republic Day',
    eventDate: '2027-01-26',
    category: 'Exchange Holiday',
    impact: 'Low',
    description: 'Equity, equity derivatives, and SLB segments closed for Republic Day.',
    source: 'NSE / BSE Holiday Calendar',
  },
];

interface LiveEquityTick {
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  changePct: number;
  lastDir: 'UP' | 'DOWN' | 'FLAT';
}

interface LiveIndexTick {
  last: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  changePct: number;
  lastDir: 'UP' | 'DOWN' | 'FLAT';
}

const TICK_INTERVAL_MS = 1000;

function roundTick(price: number, tickSize = 0.05): number {
  return Number((Math.round(price / tickSize) * tickSize).toFixed(2));
}

export class MarketDataService {
  private liveEquities = new Map<string, LiveEquityTick>();
  private liveIndices = new Map<string, LiveIndexTick>();
  private tickCount = 0;
  private lastTickAt = new Date().toISOString();
  private simulationRunning = true;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.seedLivePrices();
    this.tickTimer = setInterval(() => {
      if (this.simulationRunning) {
        this.stepSimulation();
      }
    }, TICK_INTERVAL_MS);
    if (typeof this.tickTimer.unref === 'function') {
      this.tickTimer.unref();
    }
  }

  private seedLivePrices() {
    for (const eq of MASTER_INDIAN_EQUITIES) {
      const prevClose = Number((eq.demoPrice / (1 + eq.demoChangePct / 100)).toFixed(2));
      const open = Number((prevClose * (1 + (eq.demoChangePct * 0.25) / 100)).toFixed(2));
      const daySpan = Math.max(0.5, eq.demoPrice * 0.014);
      this.liveEquities.set(eq.symbol, {
        price: eq.demoPrice,
        prevClose,
        open,
        high: Number(Math.max(open, eq.demoPrice, prevClose + daySpan * 0.45).toFixed(2)),
        low: Number(Math.min(open, eq.demoPrice, prevClose - daySpan * 0.45).toFixed(2)),
        volume: eq.demoVolume,
        changePct: eq.demoChangePct,
        lastDir: 'FLAT',
      });
    }

    for (const idx of MASTER_INDICES) {
      this.liveIndices.set(idx.symbol, {
        last: idx.demoLast,
        prevClose: idx.demoPrevClose,
        open: idx.demoOpen,
        high: idx.demoHigh,
        low: idx.demoLow,
        changePct: idx.demoChangePct,
        lastDir: 'FLAT',
      });
    }
  }

  private stepSimulation() {
    this.tickCount += 1;
    this.lastTickAt = new Date().toISOString();

    for (const eq of MASTER_INDIAN_EQUITIES) {
      const cur = this.liveEquities.get(eq.symbol);
      if (!cur) continue;

      // Update ~82% of equities per tick for natural asynchronous tape feel
      if (Math.random() > 0.82) {
        cur.lastDir = 'FLAT';
        continue;
      }

      const tickSize = eq.demoPrice >= 2000 ? 0.2 : eq.demoPrice >= 500 ? 0.1 : 0.05;
      // Mean-reverting random walk around reference price (keeps simulated range realistic ±4.5%)
      const driftFromRef = (eq.demoPrice - cur.price) / eq.demoPrice;
      const noise = (Math.random() - 0.5) * 0.0032; // ±0.16% typical step
      const stepPct = noise + driftFromRef * 0.035;
      const nextRaw = Math.max(eq.demoPrice * 0.92, Math.min(eq.demoPrice * 1.08, cur.price * (1 + stepPct)));
      let nextPrice = roundTick(nextRaw, tickSize);
      if (nextPrice === cur.price && Math.abs(noise) > 0.0005) {
        nextPrice = roundTick(cur.price + (noise > 0 ? tickSize : -tickSize), tickSize);
      }

      const lastDir: 'UP' | 'DOWN' | 'FLAT' =
        nextPrice > cur.price ? 'UP' : nextPrice < cur.price ? 'DOWN' : 'FLAT';

      cur.price = nextPrice;
      cur.high = Number(Math.max(cur.high, nextPrice).toFixed(2));
      cur.low = Number(Math.min(cur.low, nextPrice).toFixed(2));
      cur.changePct = Number((((nextPrice - cur.prevClose) / cur.prevClose) * 100).toFixed(2));
      cur.volume += Math.max(10, Math.round((eq.demoVolume / 2200) * (0.3 + Math.random() * 1.7)));
      cur.lastDir = lastDir;
    }

    for (const idx of MASTER_INDICES) {
      const cur = this.liveIndices.get(idx.symbol);
      if (!cur) continue;
      const driftFromRef = (idx.demoLast - cur.last) / idx.demoLast;
      const noise = (Math.random() - 0.5) * 0.0018; // ±0.09% typical index tick
      const stepPct = noise + driftFromRef * 0.04;
      const nextRaw = Math.max(idx.demoLast * 0.96, Math.min(idx.demoLast * 1.04, cur.last * (1 + stepPct)));
      const nextLast = roundTick(nextRaw, 0.05);
      const lastDir: 'UP' | 'DOWN' | 'FLAT' =
        nextLast > cur.last ? 'UP' : nextLast < cur.last ? 'DOWN' : 'FLAT';
      cur.last = nextLast;
      cur.high = Number(Math.max(cur.high, nextLast).toFixed(2));
      cur.low = Number(Math.min(cur.low, nextLast).toFixed(2));
      cur.changePct = Number((((nextLast - cur.prevClose) / cur.prevClose) * 100).toFixed(2));
      cur.lastDir = lastDir;
    }

    providerCache.delete('indices:true');
  }

  private getLiveEquityState(symbol: string): LiveEquityTick | undefined {
    return this.liveEquities.get(symbol);
  }

  private getLiveIndexState(symbol: string): LiveIndexTick | undefined {
    return this.liveIndices.get(symbol);
  }

  getLiveTicksSnapshot() {
    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';

    const equities: Record<
      string,
      {
        price: number;
        changePct: number;
        change: number;
        volume: number;
        high: number;
        low: number;
        lastDir: 'UP' | 'DOWN' | 'FLAT';
      }
    > = {};
    for (const [symbol, tick] of this.liveEquities.entries()) {
      equities[symbol] = {
        price: tick.price,
        changePct: tick.changePct,
        change: Number((tick.price - tick.prevClose).toFixed(2)),
        volume: tick.volume,
        high: tick.high,
        low: tick.low,
        lastDir: tick.lastDir,
      };
    }

    const indices: Record<
      string,
      {
        lastPrice: number;
        changePct: number;
        change: number;
        high: number;
        low: number;
        lastDir: 'UP' | 'DOWN' | 'FLAT';
      }
    > = {};
    for (const [symbol, tick] of this.liveIndices.entries()) {
      indices[symbol] = {
        lastPrice: tick.last,
        changePct: tick.changePct,
        change: Number((tick.last - tick.prevClose).toFixed(2)),
        high: tick.high,
        low: tick.low,
        lastDir: tick.lastDir,
      };
    }

    return {
      tickCount: this.tickCount,
      lastTickAt: this.lastTickAt,
      intervalMs: TICK_INTERVAL_MS,
      simulationRunning: this.simulationRunning,
      priceSource,
      equities,
      indices,
    };
  }

  getProviderStatus(userDemoMode = false): MarketProviderStatus {
    const providerName = process.env['MARKET_DATA_PROVIDER']?.trim() || '';
    const apiKey = process.env['MARKET_DATA_API_KEY']?.trim() || '';
    const configured = Boolean(providerName && apiKey);

    if (configured) {
      return {
        configured: true,
        providerName,
        dataFreshness: 'DELAYED',
        cacheEntries: providerCache.size,
        rateLimitRemaining: 120,
        lastCheckedAt: new Date().toISOString(),
        message: `Connected to configured provider (${providerName}).`,
      };
    }

    if (userDemoMode) {
      return {
        configured: false,
        providerName: 'Demo Reference Sandbox (Unconnected Feed)',
        dataFreshness: 'DEMO_SANDBOX',
        cacheEntries: providerCache.size,
        rateLimitRemaining: 1000,
        lastCheckedAt: new Date().toISOString(),
        message:
          'Showing clearly labeled Demo Reference Snapshot data for testing and education. Not live NSE/BSE quotes.',
      };
    }

    return {
      configured: false,
      providerName: 'No Live Feed Configured',
      dataFreshness: 'UNAVAILABLE',
      cacheEntries: providerCache.size,
      rateLimitRemaining: 0,
      lastCheckedAt: new Date().toISOString(),
      message:
        'Live NSE/BSE market data provider is not configured. Stock directory & company metadata are available; live prices are withheld until an authorized feed is connected or Demo Sandbox is explicitly enabled.',
    };
  }

  getMarketSessionInfo() {
    // Compute current IST market status accurately (NSE/BSE equity hours: Mon-Fri 09:15 - 15:30 IST)
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
    const ist = new Date(utcMs + 5.5 * 3600_000);
    const day = ist.getDay();
    const minutes = ist.getHours() * 60 + ist.getMinutes();

    let status: 'OPEN' | 'PRE_OPEN' | 'CLOSED' = 'CLOSED';
    let label = 'Market Closed';
    if (day >= 1 && day <= 5) {
      if (minutes >= 540 && minutes < 555) {
        status = 'PRE_OPEN';
        label = 'Pre-Open Session (09:00–09:15 IST)';
      } else if (minutes >= 555 && minutes <= 930) {
        status = 'OPEN';
        label = 'Regular Trading Hours (09:15–15:30 IST)';
      } else {
        label = 'After Market Hours';
      }
    } else {
      label = 'Weekend — Exchanges Closed';
    }

    return {
      status,
      label,
      istTime: ist.toISOString().replace('T', ' ').slice(0, 16) + ' IST',
    };
  }

  getIndices(useDemoSandbox: boolean): IndexSummary[] {
    const cacheKey = `indices:${useDemoSandbox}`;
    if (!useDemoSandbox) {
      const cached = getCached<IndexSummary[]>(cacheKey);
      if (cached) return cached;
    }

    const result: IndexSummary[] = MASTER_INDICES.map((idx) => {
      if (!useDemoSandbox) {
        return {
          symbol: idx.symbol,
          name: idx.name,
          exchange: idx.exchange,
          description: idx.description,
          constituentsCount: idx.constituentsCount,
          lastPrice: null,
          change: null,
          changePercent: null,
          open: null,
          high: null,
          low: null,
          prevClose: null,
          dataQuality: 'UNAVAILABLE',
          source: 'Awaiting Authorized NSE/BSE Feed',
          asOf: 'Unavailable',
          constituents: idx.constituents,
        };
      }

      const live = this.getLiveIndexState(idx.symbol);
      const lastPrice = live?.last ?? idx.demoLast;
      const prevClose = live?.prevClose ?? idx.demoPrevClose;
      const changePct = live?.changePct ?? idx.demoChangePct;
      const change = Number((lastPrice - prevClose).toFixed(2));
      return {
        symbol: idx.symbol,
        name: idx.name,
        exchange: idx.exchange,
        description: idx.description,
        constituentsCount: idx.constituentsCount,
        lastPrice,
        change,
        changePercent: changePct,
        open: live?.open ?? idx.demoOpen,
        high: live?.high ?? idx.demoHigh,
        low: live?.low ?? idx.demoLow,
        prevClose,
        dataQuality: 'DEMO_SANDBOX',
        source: 'Simulated Live Feed (Demo)',
        asOf: this.lastTickAt,
        constituents: idx.constituents,
      };
    });

    if (!useDemoSandbox) setCached(cacheKey, result);
    return result;
  }

  getIndexHistory(symbol: string, useDemoSandbox: boolean): OhlcBar[] {
    if (!useDemoSandbox) return [];
    const found = MASTER_INDICES.find((i) => i.symbol === symbol.toUpperCase());
    if (!found) return [];
    const bars = buildReferenceHistory(found.demoLast, found.symbol.charCodeAt(0) * 19, 180);
    const live = this.getLiveIndexState(found.symbol);
    if (live && bars.length > 0) {
      const last = bars[bars.length - 1]!;
      bars[bars.length - 1] = {
        ...last,
        close: live.last,
        high: Math.max(last.high, live.last),
        low: Math.min(last.low, live.last),
      };
    }
    return bars;
  }

  searchStocks(
    params: {
      query?: string;
      exchange?: string;
      sector?: string;
      marketCap?: string;
      sort?: 'gainers' | 'losers' | 'active' | 'name';
    },
    useDemoSandbox: boolean,
  ): IndianStockRecord[] {
    let rows = MASTER_INDIAN_EQUITIES.map((eq): IndianStockRecord => {
      if (!useDemoSandbox) {
        return {
          symbol: eq.symbol,
          bseCode: eq.bseCode,
          companyName: eq.companyName,
          exchanges: eq.exchanges,
          sector: eq.sector,
          industry: eq.industry,
          marketCapCategory: eq.marketCapCategory,
          marketCapCr: null,
          overview: eq.overview,
          headquarters: eq.headquarters,
          isin: eq.isin,
          lastPrice: null,
          change: null,
          changePercent: null,
          volume: null,
          week52High: null,
          week52Low: null,
          dataQuality: 'UNAVAILABLE',
          source: 'Exchange Master Directory (Prices Unavailable)',
          asOf: 'Live feed not configured',
          financials: null,
        };
      }

      const live = this.getLiveEquityState(eq.symbol);
      const lastPrice = live?.price ?? eq.demoPrice;
      const prevClose = live?.prevClose ?? Number((eq.demoPrice / (1 + eq.demoChangePct / 100)).toFixed(2));
      const changePct = live?.changePct ?? eq.demoChangePct;
      const change = Number((lastPrice - prevClose).toFixed(2));
      return {
        symbol: eq.symbol,
        bseCode: eq.bseCode,
        companyName: eq.companyName,
        exchanges: eq.exchanges,
        sector: eq.sector,
        industry: eq.industry,
        marketCapCategory: eq.marketCapCategory,
        marketCapCr: eq.marketCapCr,
        overview: eq.overview,
        headquarters: eq.headquarters,
        isin: eq.isin,
        lastPrice,
        change,
        changePercent: changePct,
        volume: live?.volume ?? eq.demoVolume,
        week52High: Math.max(eq.demo52High, lastPrice),
        week52Low: Math.min(eq.demo52Low, lastPrice),
        dataQuality: 'DEMO_SANDBOX',
        source: 'Simulated Live Feed (Demo)',
        asOf: this.lastTickAt,
        financials: eq.demoFinancials,
      };
    });

    if (params.query?.trim()) {
      const q = params.query.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.symbol.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.bseCode.includes(q) ||
          r.sector.toLowerCase().includes(q) ||
          r.industry.toLowerCase().includes(q),
      );
    }

    if (params.exchange && params.exchange !== 'ALL') {
      rows = rows.filter((r) => r.exchanges.includes(params.exchange as 'NSE' | 'BSE'));
    }

    if (params.sector && params.sector !== 'ALL') {
      rows = rows.filter((r) => r.sector === params.sector);
    }

    if (params.marketCap && params.marketCap !== 'ALL') {
      rows = rows.filter((r) => r.marketCapCategory === params.marketCap);
    }

    if (params.sort === 'gainers' && useDemoSandbox) {
      rows.sort((a, b) => (b.changePercent ?? -999) - (a.changePercent ?? -999));
    } else if (params.sort === 'losers' && useDemoSandbox) {
      rows.sort((a, b) => (a.changePercent ?? 999) - (b.changePercent ?? 999));
    } else if (params.sort === 'active' && useDemoSandbox) {
      rows.sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    } else {
      rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
    }

    return rows;
  }

  getStockDetail(symbol: string, useDemoSandbox: boolean) {
    const cleanSymbol = symbol.toUpperCase();
    const list = this.searchStocks({}, useDemoSandbox);
    const stock = list.find((s) => s.symbol === cleanSymbol || s.bseCode === cleanSymbol) ?? null;
    if (!stock) return null;

    const eqMaster = MASTER_INDIAN_EQUITIES.find((e) => e.symbol === stock.symbol);
    const history =
      useDemoSandbox && eqMaster
        ? buildReferenceHistory(eqMaster.demoPrice, eqMaster.symbol.charCodeAt(0) * 31, 180)
        : [];
    const live = eqMaster ? this.getLiveEquityState(eqMaster.symbol) : undefined;
    if (live && history.length > 0) {
      const lastBar = history[history.length - 1]!;
      history[history.length - 1] = {
        ...lastBar,
        close: live.price,
        high: Math.max(lastBar.high, live.price),
        low: Math.min(lastBar.low, live.price),
        volume: Math.max(lastBar.volume, live.volume),
      };
    }
    const news = NEWS_CATALOG.filter((n) => n.relatedSymbols.includes(stock.symbol));

    return { stock, history, news };
  }

  getSectors(): string[] {
    return Array.from(new Set(MASTER_INDIAN_EQUITIES.map((e) => e.sector))).sort();
  }

  getNewsAndEvents(category?: string) {
    const news =
      category && category !== 'ALL'
        ? NEWS_CATALOG.filter((n) => n.category === category)
        : NEWS_CATALOG;
    return { news, events: UPCOMING_EVENTS };
  }

  getPaperQuote(symbol: string): {
    symbol: string;
    companyName: string;
    exchanges: Array<'NSE' | 'BSE'>;
    sector: string;
    price: number;
    changePercent: number;
    volume: number;
    week52High: number;
    week52Low: number;
    priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
    asOf: string;
  } | null {
    const clean = symbol.trim().toUpperCase();
    const eq = MASTER_INDIAN_EQUITIES.find((e) => e.symbol === clean || e.bseCode === clean);
    if (!eq) return null;

    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';

    const live = this.getLiveEquityState(eq.symbol);
    const price = live?.price ?? eq.demoPrice;
    return {
      symbol: eq.symbol,
      companyName: eq.companyName,
      exchanges: eq.exchanges,
      sector: eq.sector,
      price,
      changePercent: live?.changePct ?? eq.demoChangePct,
      volume: live?.volume ?? eq.demoVolume,
      week52High: Math.max(eq.demo52High, price),
      week52Low: Math.min(eq.demo52Low, price),
      priceSource,
      asOf: this.lastTickAt,
    };
  }

  getAllPaperQuotes() {
    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';
    return MASTER_INDIAN_EQUITIES.map((eq) => {
      const live = this.getLiveEquityState(eq.symbol);
      const price = live?.price ?? eq.demoPrice;
      return {
        symbol: eq.symbol,
        companyName: eq.companyName,
        exchanges: eq.exchanges,
        sector: eq.sector,
        marketCapCategory: eq.marketCapCategory,
        price,
        changePercent: live?.changePct ?? eq.demoChangePct,
        volume: live?.volume ?? eq.demoVolume,
        week52High: Math.max(eq.demo52High, price),
        week52Low: Math.min(eq.demo52Low, price),
        lastDir: live?.lastDir ?? 'FLAT',
        priceSource,
        asOf: this.lastTickAt,
      };
    });
  }

  getOptionExpiries() {
    return [
      { code: '2026-12-24', label: '24 Dec 2026 (Weekly)', shortTag: '24DEC', dte: 7 },
      { code: '2026-12-31', label: '31 Dec 2026 (Monthly)', shortTag: '31DEC', dte: 14 },
      { code: '2027-01-28', label: '28 Jan 2027 (Next Month)', shortTag: '28JAN', dte: 42 },
    ];
  }

  getOptionUnderlyings() {
    const niftyLive = this.getLiveIndexState('NIFTY50')?.last ?? 24385.6;
    const bankNiftyLive = this.getLiveIndexState('BANKNIFTY')?.last ?? 52140.25;
    const finNiftyBase = 23890.0 * (niftyLive / 24385.6);
    const specs: Array<{
      symbol: string;
      name: string;
      spotPrice: number;
      lotSize: number;
      strikeStep: number;
      kind: 'INDEX' | 'STOCK';
    }> = [
      { symbol: 'NIFTY', name: 'NIFTY 50 Index Options', spotPrice: roundTick(niftyLive, 0.05), lotSize: 75, strikeStep: 50, kind: 'INDEX' },
      { symbol: 'BANKNIFTY', name: 'NIFTY BANK Index Options', spotPrice: roundTick(bankNiftyLive, 0.05), lotSize: 30, strikeStep: 100, kind: 'INDEX' },
      { symbol: 'FINNIFTY', name: 'NIFTY FIN SERVICE Options', spotPrice: roundTick(finNiftyBase, 0.05), lotSize: 65, strikeStep: 50, kind: 'INDEX' },
      { symbol: 'RELIANCE', name: 'Reliance Industries F&O', spotPrice: this.getLiveEquityState('RELIANCE')?.price ?? 1284.5, lotSize: 500, strikeStep: 20, kind: 'STOCK' },
      { symbol: 'TCS', name: 'Tata Consultancy Services F&O', spotPrice: this.getLiveEquityState('TCS')?.price ?? 4118.25, lotSize: 175, strikeStep: 50, kind: 'STOCK' },
      { symbol: 'HDFCBANK', name: 'HDFC Bank Limited F&O', spotPrice: this.getLiveEquityState('HDFCBANK')?.price ?? 1798.4, lotSize: 550, strikeStep: 20, kind: 'STOCK' },
      { symbol: 'INFY', name: 'Infosys Limited F&O', spotPrice: this.getLiveEquityState('INFY')?.price ?? 1914.6, lotSize: 400, strikeStep: 20, kind: 'STOCK' },
      { symbol: 'SBIN', name: 'State Bank of India F&O', spotPrice: this.getLiveEquityState('SBIN')?.price ?? 834.15, lotSize: 750, strikeStep: 10, kind: 'STOCK' },
    ];

    return specs.map((s) => ({
      ...s,
      atmStrike: Math.round(s.spotPrice / s.strikeStep) * s.strikeStep,
    }));
  }

  private computeOptionSide(
    underlying: { symbol: string; spotPrice: number; lotSize: number; strikeStep: number; kind: 'INDEX' | 'STOCK' },
    expiryMeta: { code: string; shortTag: string; dte: number },
    strikePrice: number,
    optionType: 'CE' | 'PE',
  ) {
    const spot = underlying.spotPrice;
    const tYears = Math.max(expiryMeta.dte, 1) / 365;
    const baseIv = underlying.kind === 'INDEX' ? 0.145 : 0.245;
    const moneyness = (strikePrice - spot) / spot;
    const skew = optionType === 'PE' ? Math.max(0, -moneyness) * 0.28 : Math.max(0, moneyness) * 0.14;
    const iv = Number(((baseIv + skew + Math.abs(moneyness) * 0.12) * 100).toFixed(2));
    const sigma = iv / 100;

    const intrinsic =
      optionType === 'CE' ? Math.max(0, spot - strikePrice) : Math.max(0, strikePrice - spot);
    const atmTimeValue = spot * sigma * Math.sqrt(tYears) * 0.3989;
    const distanceRatio = Math.abs(strikePrice - spot) / (spot * sigma * Math.sqrt(tYears) + 1e-6);
    const timeValue = atmTimeValue * Math.exp(-0.48 * distanceRatio * distanceRatio);
    const ltp = Number(Math.max(1.25, intrinsic + timeValue).toFixed(2));

    // Smooth approximation of Delta & Theta
    const z = (spot - strikePrice) / (spot * sigma * Math.sqrt(tYears) + 1e-6);
    const sigmoid = 1 / (1 + Math.exp(-1.7 * z));
    const delta =
      optionType === 'CE'
        ? Number(Math.min(0.96, Math.max(0.04, sigmoid)).toFixed(2))
        : Number(Math.max(-0.96, Math.min(-0.04, sigmoid - 1)).toFixed(2));
    const theta = Number((-((timeValue / Math.max(expiryMeta.dte, 1)) * 0.85)).toFixed(2));

    // Deterministic OI & Volume & daily % change
    const hashSeed =
      underlying.symbol.charCodeAt(0) * 97 +
      Math.round(strikePrice) +
      (optionType === 'CE' ? 17 : 53) +
      expiryMeta.dte * 11;
    const oi = Math.round((80_000 + ((hashSeed * 7919) % 2_400_000)) * Math.exp(-0.18 * distanceRatio));
    const volume = Math.round(oi * (0.28 + ((hashSeed % 17) / 40)));
    const changePct = Number(
      (((optionType === 'CE' ? 1 : -1) * (2.4 + ((hashSeed % 19) - 9) * 0.85))).toFixed(2),
    );
    const marginPerLot = Math.max(
      25_000,
      Number((spot * 0.12 * underlying.lotSize).toFixed(2)),
    );

    return {
      contractSymbol: `${underlying.symbol} ${expiryMeta.shortTag} ${strikePrice} ${optionType}`,
      ltp,
      changePct,
      iv,
      delta,
      theta,
      oi,
      volume,
      marginPerLot,
    };
  }

  getOptionChain(underlyingSymbol: string, expiryCode?: string) {
    const underlyings = this.getOptionUnderlyings();
    const cleanUnderlying = underlyingSymbol.trim().toUpperCase();
    const underlying = underlyings.find((u) => u.symbol === cleanUnderlying) || underlyings[0]!;
    const expiries = this.getOptionExpiries();
    const expiryMeta = expiries.find((e) => e.code === expiryCode) || expiries[0]!;
    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';

    const rows = [];
    for (let offset = -7; offset <= 7; offset++) {
      const strikePrice = Number((underlying.atmStrike + offset * underlying.strikeStep).toFixed(2));
      rows.push({
        strikePrice,
        isAtm: offset === 0,
        ce: this.computeOptionSide(underlying, expiryMeta, strikePrice, 'CE'),
        pe: this.computeOptionSide(underlying, expiryMeta, strikePrice, 'PE'),
      });
    }

    return {
      underlying,
      availableUnderlyings: underlyings,
      expiries: expiries.map(({ code, label, dte }) => ({ code, label, dte })),
      activeExpiry: expiryMeta.code,
      rows,
      priceSource,
      asOf: status.configured ? new Date().toISOString() : REFERENCE_SNAPSHOT_DATE,
    };
  }

  getOptionContract(
    underlyingSymbol: string,
    expiryCode: string,
    strikePrice: number,
    optionType: 'CE' | 'PE',
  ) {
    const underlyings = this.getOptionUnderlyings();
    const underlying = underlyings.find((u) => u.symbol === underlyingSymbol.trim().toUpperCase());
    const expiries = this.getOptionExpiries();
    const expiryMeta = expiries.find((e) => e.code === expiryCode);
    if (!underlying || !expiryMeta || !Number.isFinite(strikePrice) || strikePrice <= 0) {
      return null;
    }
    const diff = Math.abs(strikePrice - underlying.atmStrike);
    if (diff > underlying.strikeStep * 15) return null;

    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';
    const sideQuote = this.computeOptionSide(underlying, expiryMeta, strikePrice, optionType);
    return {
      underlying: underlying.symbol,
      spotPrice: underlying.spotPrice,
      lotSize: underlying.lotSize,
      expiry: expiryMeta.code,
      strikePrice,
      optionType,
      priceSource,
      asOf: status.configured ? new Date().toISOString() : REFERENCE_SNAPSHOT_DATE,
      ...sideQuote,
    };
  }

  private getFuturesExpiries() {
    const base = new Date();
    const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const expiries: Array<{ code: string; label: string; shortTag: string; dte: number }> = [];
    for (let i = 0; i < 3; i++) {
      const target = new Date(base.getFullYear(), base.getMonth() + i + 1, 0);
      // Last Thursday of the month
      while (target.getDay() !== 4) {
        target.setDate(target.getDate() - 1);
      }
      if (target.getTime() <= base.getTime() + 86_400_000) {
        const nextMonth = new Date(base.getFullYear(), base.getMonth() + i + 2, 0);
        while (nextMonth.getDay() !== 4) {
          nextMonth.setDate(nextMonth.getDate() - 1);
        }
        target.setTime(nextMonth.getTime());
      }
      const dte = Math.max(2, Math.ceil((target.getTime() - base.getTime()) / 86_400_000));
      const mm = monthNames[target.getMonth()]!;
      const yy = String(target.getFullYear()).slice(-2);
      const code = target.toISOString().slice(0, 10);
      const shortTag = `${mm}${yy}`;
      expiries.push({
        code,
        label: `${target.getDate()} ${mm} ${target.getFullYear()} (${dte}d)`,
        shortTag,
        dte,
      });
    }
    return expiries;
  }

  private computeFuturesQuote(
    underlying: { symbol: string; name: string; spotPrice: number; lotSize: number; kind: 'INDEX' | 'STOCK' },
    expiryMeta: { code: string; label: string; shortTag: string; dte: number },
    priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE',
  ) {
    const annualCarryRate = 0.068; // ~6.8% Indian repo/cost-of-carry benchmark
    const futuresPrice = Number(
      (underlying.spotPrice * (1 + annualCarryRate * (expiryMeta.dte / 365))).toFixed(2),
    );
    const basis = Number((futuresPrice - underlying.spotPrice).toFixed(2));
    const basisPct = underlying.spotPrice > 0 ? Number(((basis / underlying.spotPrice) * 100).toFixed(2)) : 0;
    const marginPct = underlying.kind === 'INDEX' ? 0.14 : 0.18;
    const marginPerLot = Number((futuresPrice * underlying.lotSize * marginPct).toFixed(2));
    const hash = underlying.symbol.charCodeAt(0) * 131 + expiryMeta.dte * 19;
    const oi = Math.round((250_000 + ((hash * 6173) % 8_500_000)) * (expiryMeta.dte < 35 ? 1 : 0.42));
    const volume = Math.round(oi * (0.32 + ((hash % 13) / 40)));
    const changePct = Number(((((hash % 23) - 11) * 0.24)).toFixed(2));

    return {
      contractSymbol: `${underlying.symbol} ${expiryMeta.shortTag} FUT`,
      underlying: underlying.symbol,
      underlyingName: underlying.name,
      kind: underlying.kind,
      expiry: expiryMeta.code,
      expiryLabel: expiryMeta.label,
      dte: expiryMeta.dte,
      spotPrice: underlying.spotPrice,
      futuresPrice,
      basis,
      basisPct,
      lotSize: underlying.lotSize,
      changePct,
      oi,
      volume,
      marginPerLot,
      marginPct: Number((marginPct * 100).toFixed(0)),
      priceSource,
    };
  }

  getFuturesChain(underlyingSymbol?: string) {
    const underlyings = this.getOptionUnderlyings();
    const expiries = this.getFuturesExpiries();
    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';

    const clean = underlyingSymbol?.trim().toUpperCase();
    const filtered = clean && clean !== 'ALL'
      ? underlyings.filter((u) => u.symbol === clean)
      : underlyings;

    const contracts = filtered.flatMap((u) =>
      expiries.map((ex) => this.computeFuturesQuote(u, ex, priceSource)),
    );

    return {
      contracts,
      availableUnderlyings: underlyings,
      expiries: expiries.map(({ code, label, dte }) => ({ code, label, dte })),
      priceSource,
      asOf: status.configured ? new Date().toISOString() : REFERENCE_SNAPSHOT_DATE,
    };
  }

  getFuturesContract(underlyingSymbol: string, expiryCode: string) {
    const underlyings = this.getOptionUnderlyings();
    const underlying = underlyings.find((u) => u.symbol === underlyingSymbol.trim().toUpperCase());
    const expiries = this.getFuturesExpiries();
    const expiryMeta = expiries.find((e) => e.code === expiryCode);
    if (!underlying || !expiryMeta) return null;
    const status = this.getProviderStatus(true);
    const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured
      ? 'DELAYED'
      : 'DEMO DATA';
    return this.computeFuturesQuote(underlying, expiryMeta, priceSource);
  }

  private buildDeterministicDepthLevels(
    ltp: number,
    tickSize: number,
    seedBase: number,
    baseQty: number,
  ) {
    let seed = Math.abs(seedBase) + 9173;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const bids: Array<{ price: number; orders: number; qty: number }> = [];
    const asks: Array<{ price: number; orders: number; qty: number }> = [];

    for (let lvl = 0; lvl < 5; lvl++) {
      const bidPrice = Number(Math.max(tickSize, ltp - (lvl + 1) * tickSize).toFixed(2));
      const askPrice = Number((ltp + (lvl + 1) * tickSize).toFixed(2));

      const bidOrders = Math.max(1, Math.round(2 + nextRand() * 18 + lvl * 2));
      const askOrders = Math.max(1, Math.round(2 + nextRand() * 17 + lvl * 2));

      const bidQty = Math.max(
        1,
        Math.round(baseQty * (0.45 + nextRand() * 1.65) * (1 + lvl * 0.22)),
      );
      const askQty = Math.max(
        1,
        Math.round(baseQty * (0.45 + nextRand() * 1.65) * (1 + lvl * 0.22)),
      );

      bids.push({ price: bidPrice, orders: bidOrders, qty: bidQty });
      asks.push({ price: askPrice, orders: askOrders, qty: askQty });
    }

    const extraBidBulk = Math.round(baseQty * (8 + nextRand() * 18));
    const extraAskBulk = Math.round(baseQty * (8 + nextRand() * 18));
    const totalBidQty = bids.reduce((s, b) => s + b.qty, 0) + extraBidBulk;
    const totalAskQty = asks.reduce((s, a) => s + a.qty, 0) + extraAskBulk;

    return { bids, asks, totalBidQty, totalAskQty, randSample: nextRand() };
  }

  getMarketDepth(
    symbol: string,
    exchange: 'NSE' | 'BSE',
    useDemoSandbox: boolean,
  ) {
    const clean = symbol.trim().toUpperCase();
    const eq = MASTER_INDIAN_EQUITIES.find((e) => e.symbol === clean || e.bseCode === clean);
    if (!eq) return null;

    const status = this.getProviderStatus(useDemoSandbox);
    const activeData = status.configured || useDemoSandbox;

    if (!activeData) {
      return {
        symbol: eq.symbol,
        displayName: eq.companyName,
        exchange,
        instrumentKind: 'EQUITY' as const,
        ltp: null,
        change: null,
        changePercent: null,
        bids: [],
        asks: [],
        totalBidQty: 0,
        totalAskQty: 0,
        ohlc: {
          open: null,
          high: null,
          low: null,
          prevClose: null,
          volume: null,
          avgTradedPrice: null,
          lastTradedQty: null,
          lastTradedAt: 'Live feed not configured',
          lowerCircuit: null,
          upperCircuit: null,
        },
        dataQuality: 'UNAVAILABLE' as const,
        priceSource: 'UNAVAILABLE' as const,
        asOf: 'Live feed not configured',
      };
    }

    const live = this.getLiveEquityState(eq.symbol);
    const bseOffset = exchange === 'BSE' ? 0.15 : 0;
    const baseLtp = live?.price ?? eq.demoPrice;
    const ltp = Number((baseLtp + bseOffset).toFixed(2));
    const prevClose = Number(((live?.prevClose ?? ltp / (1 + eq.demoChangePct / 100)) + bseOffset).toFixed(2));
    const change = Number((ltp - prevClose).toFixed(2));
    const changePct = live?.changePct ?? eq.demoChangePct;
    const volume = live?.volume ?? eq.demoVolume;

    const tickSize = ltp >= 2000 ? 0.25 : ltp >= 500 ? 0.1 : 0.05;
    const seed =
      eq.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0) +
      (exchange === 'BSE' ? 401 : 0) +
      (this.tickCount % 97) * 13;
    const baseQty = Math.max(15, Math.round(volume / 22000));

    const { bids, asks, totalBidQty, totalAskQty, randSample } =
      this.buildDeterministicDepthLevels(ltp, tickSize, seed, baseQty);

    const open = Number((live?.open ?? prevClose * (1 + (changePct * 0.25) / 100)).toFixed(2));
    const high = Number(Math.max(live?.high ?? ltp, open, ltp).toFixed(2));
    const low = Number(Math.min(live?.low ?? ltp, open, ltp).toFixed(2));
    const avgTradedPrice = Number(((open + high + low + ltp) / 4).toFixed(2));
    const lastTradedQty = Math.max(1, Math.round(5 + randSample * 95));
    const lowerCircuit = Number((prevClose * 0.9).toFixed(2));
    const upperCircuit = Number((prevClose * 1.1).toFixed(2));
    const istClock = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 19) + ' IST';

    return {
      symbol: eq.symbol,
      displayName: eq.companyName,
      exchange,
      instrumentKind: 'EQUITY' as const,
      ltp,
      change,
      changePercent: changePct,
      bids,
      asks,
      totalBidQty,
      totalAskQty,
      ohlc: {
        open,
        high,
        low,
        prevClose,
        volume: volume + (exchange === 'BSE' ? -Math.round(volume * 0.72) : 0),
        avgTradedPrice,
        lastTradedQty,
        lastTradedAt: istClock,
        lowerCircuit,
        upperCircuit,
      },
      dataQuality: status.configured ? ('DELAYED' as const) : ('DEMO_SANDBOX' as const),
      priceSource: status.configured ? ('DELAYED' as const) : ('DEMO DATA' as const),
      asOf: this.lastTickAt,
    };
  }

  getOptionMarketDepth(
    underlyingSymbol: string,
    expiryCode: string,
    strikePrice: number,
    optionType: 'CE' | 'PE',
    useDemoSandbox: boolean,
  ) {
    const contract = this.getOptionContract(underlyingSymbol, expiryCode, strikePrice, optionType);
    if (!contract) return null;

    const status = this.getProviderStatus(useDemoSandbox);
    const activeData = status.configured || useDemoSandbox;
    if (!activeData) {
      return {
        symbol: contract.contractSymbol,
        displayName: `${contract.underlying} ${contract.strikePrice} ${contract.optionType} (${contract.expiry})`,
        exchange: 'NFO' as const,
        instrumentKind: 'OPTION' as const,
        ltp: null,
        change: null,
        changePercent: null,
        bids: [],
        asks: [],
        totalBidQty: 0,
        totalAskQty: 0,
        ohlc: {
          open: null,
          high: null,
          low: null,
          prevClose: null,
          volume: null,
          avgTradedPrice: null,
          lastTradedQty: null,
          lastTradedAt: 'Live feed not configured',
          lowerCircuit: null,
          upperCircuit: null,
        },
        dataQuality: 'UNAVAILABLE' as const,
        priceSource: 'UNAVAILABLE' as const,
        asOf: 'Live feed not configured',
      };
    }

    const ltp = contract.ltp;
    const prevClose = Number((ltp / (1 + contract.changePct / 100)).toFixed(2));
    const change = Number((ltp - prevClose).toFixed(2));
    const seed =
      contract.contractSymbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 0) +
      (this.tickCount % 97) * 11;
    const baseLotQty = contract.lotSize * 3;

    const { bids, asks, totalBidQty, totalAskQty, randSample } =
      this.buildDeterministicDepthLevels(ltp, 0.05, seed, baseLotQty);

    const open = Number((prevClose * (1 + (contract.changePct * 0.2) / 100)).toFixed(2));
    const high = Number((Math.max(open, ltp) * 1.09).toFixed(2));
    const low = Number(Math.max(0.05, Math.min(open, ltp) * 0.91).toFixed(2));
    const avgTradedPrice = Number(((open + high + low + ltp) / 4).toFixed(2));

    return {
      symbol: contract.contractSymbol,
      displayName: `${contract.underlying} · Exp ${contract.expiry} · Lot ${contract.lotSize}`,
      exchange: 'NFO' as const,
      instrumentKind: 'OPTION' as const,
      ltp,
      change,
      changePercent: contract.changePct,
      bids,
      asks,
      totalBidQty,
      totalAskQty,
      ohlc: {
        open,
        high,
        low,
        prevClose,
        volume: contract.volume,
        avgTradedPrice,
        lastTradedQty: contract.lotSize * Math.max(1, Math.round(1 + randSample * 4)),
        lastTradedAt: '15:29:59 IST',
        lowerCircuit: 0.05,
        upperCircuit: Number((ltp * 2.15).toFixed(2)),
      },
      dataQuality: status.configured ? ('DELAYED' as const) : ('DEMO_SANDBOX' as const),
      priceSource: contract.priceSource,
      asOf: contract.asOf,
    };
  }
}

export const marketDataService = new MarketDataService();
