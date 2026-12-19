export interface BrandConfiguration {
  productName: string;
  isTemporaryName: boolean;
  tagline: string;
  shortDescription: string;
  parentOrganization: string;
  technologyDivision: string;
  attributionLine: string;
  marketFocus: string;
  supportedExchanges: string[];
  logoAssetPath: string;
  colors: {
    rupeeLight: string;
    rupeeDark: string;
    rupeeAltBrown: string;
    marketGreen: string;
    marketRed: string;
    accentLight: string;
    accentDark: string;
  };
  regulatoryDisclaimer: string;
}

export const BRAND_CONFIG: BrandConfiguration = {
  productName: 'DALALX',
  isTemporaryName: true,
  tagline: 'Understand Markets. Organize Research. Trade Smarter.',
  shortDescription:
    'An Indian stock-market productivity, fundamental research, manual portfolio tracking, and trading discipline platform built for NSE and BSE investors and learners.',
  parentOrganization: 'NCSR Group of Companies Pvt. Ltd.',
  technologyDivision: 'N.Tech.Sol – NCSR Technological Solutions',
  attributionLine:
    'A product developed by N.Tech.Sol, a technology division of NCSR Group of Companies Pvt. Ltd.',
  marketFocus: 'Indian Equity Markets (NSE & BSE) · Global Multi-Exchange Ready Architecture',
  supportedExchanges: ['NSE', 'BSE'],
  logoAssetPath: '/assets/aistudio/WhatsApp_Image_2026-12-18_at_5.32.55_PM_d55ef45a.jpeg',
  colors: {
    rupeeLight: '#171717',
    rupeeDark: '#F8FAFC',
    rupeeAltBrown: '#33251D',
    marketGreen: '#16A34A',
    marketRed: '#E53935',
    accentLight: '#1D4ED8',
    accentDark: '#3B82F6',
  },
  regulatoryDisclaimer:
    'DALALX is a market productivity, research organization, and educational recordkeeping platform. It is NOT a stock exchange, SEBI-registered broker, or investment adviser, and does not execute real-money trades or guarantee market returns.',
};
