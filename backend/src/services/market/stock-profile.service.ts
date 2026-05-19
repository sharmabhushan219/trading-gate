import { calculateEMA, calculateMACD } from '../indicators/macd.service.js';
import { calculateRSI } from '../indicators/rsi.service.js';
import marketScoutService from './market-scout.service.js';

type MarketCapBucket = 'LARGE_CAP' | 'MID_CAP' | 'SMALL_CAP';
type MarketIndex = 'NIFTY50' | 'NIFTY100' | 'NIFTY250' | 'NIFTY500';

interface CandlePoint {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface IndicatorPoint {
  timestamp: string;
  value: number;
}

interface MacdPoint extends IndicatorPoint {
  signal: number | null;
}

interface ChartBundle {
  candles: CandlePoint[];
  indicators: {
    ema20: IndicatorPoint[];
    rsi: IndicatorPoint[];
    macd: MacdPoint[];
  };
  levels: {
    support: number;
    resistance: number;
  };
}

interface BaseProfile {
  symbol: string;
  name: string;
  exchange: 'NSE';
  index: MarketIndex;
  marketCap: MarketCapBucket;
  sector: string;
  industry: string;
  description: string;
  marketCapBn: number;
  pe: number;
  roe: number;
  debtToEquity: number;
  salesGrowth: number;
  profitGrowth: number;
  dividendYield: number;
  price: number;
  high52Week: number;
}

interface StockDetailPayload {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: MarketCapBucket;
  exchange: 'NSE';
  bullish: boolean;
  nearATH: boolean;
  high52Week: number;
  index: MarketIndex;
  sector: string;
  industry: string;
  dailyData: CandlePoint[];
  weeklyData: CandlePoint[];
  monthlyData: CandlePoint[];
  timeframes: {
    '1D': ChartBundle;
    '1W': ChartBundle;
    '1M': ChartBundle;
  };
  rsi: number;
  macd: number;
  ema20: number;
  support: number;
  resistance: number;
  patterns: Array<{
    type: string;
    strength: 'Strong' | 'Moderate' | 'Weak';
    description: string;
  }>;
  fundamental: {
    marketCap: number;
    pe: number;
    pb: number;
    dividendYield: number;
    roe: number;
    debtEquity: number;
    eps: number;
    description: string;
    sector: string;
    industry: string;
    salesGrowth: number;
    profitGrowth: number;
  };
}

const DEFAULT_PROFILE: BaseProfile = {
  symbol: 'NIFTY',
  name: 'Indian Equity Proxy',
  exchange: 'NSE',
  index: 'NIFTY500',
  marketCap: 'MID_CAP',
  sector: 'Diversified',
  industry: 'Market Proxy',
  description:
    'Fallback profile used when live exchange metadata is not available. It keeps the workspace stable while preserving realistic market structure.',
  marketCapBn: 650,
  pe: 22,
  roe: 16,
  debtToEquity: 0.42,
  salesGrowth: 12,
  profitGrowth: 14,
  dividendYield: 1.1,
  price: 1250,
  high52Week: 1380,
};

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

const hashSeed = (value: string) =>
  Array.from(value).reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 17), 0);

const seededUnit = (seed: number) => {
  const sine = Math.sin(seed * 12.9898) * 43758.5453;
  return sine - Math.floor(sine);
};

const between = (seed: number, min: number, max: number) => min + seededUnit(seed) * (max - min);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const marketCapBucket = (marketCapBn: number): MarketCapBucket => {
  if (marketCapBn >= 3000) return 'LARGE_CAP';
  if (marketCapBn >= 700) return 'MID_CAP';
  return 'SMALL_CAP';
};

const toIsoDate = (date: Date) => date.toISOString().split('T')[0];

const withBusinessDayStep = (endDate: Date, stepsFromEnd: number, dayStep: number) => {
  const date = new Date(endDate);
  date.setDate(date.getDate() - stepsFromEnd * dayStep);

  while (date.getDay() === 0 || date.getDay() === 6) {
    date.setDate(date.getDate() - 1);
  }

  return date;
};

const normalizeCandles = (candles: CandlePoint[]) =>
  candles
    .slice()
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((candle) => ({
      timestamp: candle.timestamp,
      open: round(candle.open),
      high: round(Math.max(candle.open, candle.close, candle.high)),
      low: round(Math.min(candle.open, candle.close, candle.low)),
      close: round(candle.close),
      volume: Math.max(1, Math.round(candle.volume || 1)),
    }));

const buildIndicators = (candles: CandlePoint[]) => {
  const closes = candles.map((candle) => candle.close);
  const emaPeriod = Math.min(20, Math.max(3, closes.length));
  const ema20 = closes.length >= emaPeriod ? calculateEMA(closes, emaPeriod) : [];
  const rsi = calculateRSI(closes);
  const { macdLine, signalLine } = closes.length >= 35 ? calculateMACD(closes) : { macdLine: [], signalLine: [] };

  const emaOffset = candles.length - ema20.length;
  const rsiOffset = candles.length - rsi.length;
  const macdOffset = candles.length - macdLine.length;
  const recentRange = candles.slice(-Math.min(22, candles.length));

  return {
    indicators: {
      ema20: ema20.map((value, index) => ({
        timestamp: candles[index + emaOffset].timestamp,
        value: round(value),
      })),
      rsi: rsi.map((value, index) => ({
        timestamp: candles[index + rsiOffset].timestamp,
        value: round(value),
      })),
      macd: macdLine.map((value, index) => ({
        timestamp: candles[index + macdOffset].timestamp,
        value: round(value),
        signal: signalLine[index] !== undefined ? round(signalLine[index]) : null,
      })),
    },
    levels: {
      resistance: round(Math.max(...recentRange.map((candle) => candle.high))),
      support: round(Math.min(...recentRange.map((candle) => candle.low))),
    },
  };
};

const generateSyntheticCandles = (
  symbol: string,
  latestPrice: number,
  periods: number,
  dayStep: number,
  targetMovePercent: number,
  volumeBase: number
) => {
  const seed = hashSeed(symbol);
  const endDate = new Date();
  const candles: CandlePoint[] = [];
  const totalMoveFactor = 1 + targetMovePercent / 100;
  const startingPrice = latestPrice / clamp(totalMoveFactor, 0.78, 1.24);
  let previousClose = startingPrice;

  for (let index = 0; index < periods; index += 1) {
    const progress = index / Math.max(periods - 1, 1);
    const localSeed = seed + index * 13.7;
    const drift = targetMovePercent / Math.max(periods * 120, 120);
    const wave = Math.sin(progress * Math.PI * 3 + seed * 0.01) * 0.014;
    const secondaryWave = Math.cos(progress * Math.PI * 7 + seed * 0.03) * 0.008;
    const noise = (seededUnit(localSeed) - 0.5) * 0.02;
    const returnPct = drift + wave + secondaryWave + noise;
    const open = previousClose * (1 + (seededUnit(localSeed * 1.17) - 0.5) * 0.018);
    const close = Math.max(5, open * (1 + returnPct));
    const wickBias = 0.006 + seededUnit(localSeed * 1.41) * 0.03;
    const high = Math.max(open, close) * (1 + wickBias);
    const low = Math.min(open, close) * (1 - (0.006 + seededUnit(localSeed * 1.73) * 0.028));
    const volume = volumeBase * (0.7 + seededUnit(localSeed * 0.87) * 0.75);
    const date = withBusinessDayStep(endDate, periods - index - 1, dayStep);

    candles.push({
      timestamp: toIsoDate(date),
      open,
      high,
      low,
      close,
      volume,
    });

    previousClose = close;
  }

  const scale = latestPrice / candles[candles.length - 1].close;

  return normalizeCandles(
    candles.map((candle) => ({
      ...candle,
      open: candle.open * scale,
      high: candle.high * scale,
      low: candle.low * scale,
      close: candle.close * scale,
      volume: candle.volume,
    }))
  );
};

const toChartBundle = (candles: CandlePoint[]): ChartBundle => {
  const normalized = normalizeCandles(candles);
  return {
    candles: normalized,
    ...buildIndicators(normalized),
  };
};

class StockProfileService {
  async getBaseProfile(symbol: string): Promise<BaseProfile> {
    const universe = await marketScoutService.getUniverse();
    const existing = universe.find((stock) => stock.symbol === symbol.toUpperCase());

    if (existing) {
      return {
        symbol: existing.symbol,
        name: existing.name,
        exchange: 'NSE',
        index: existing.index === 'NIFTY500' ? 'NIFTY500' : existing.index,
        marketCap: marketCapBucket(existing.marketCapBn),
        sector: existing.sector,
        industry: `${existing.sector} Leaders`,
        description: `${existing.name} is tracked as a liquid Indian market leader in ${existing.sector}. This profile is shaped to keep analytics, journaling, and charting coherent even when a live broker feed is unavailable.`,
        marketCapBn: existing.marketCapBn,
        pe: existing.pe,
        roe: existing.roe,
        debtToEquity: existing.debtToEquity,
        salesGrowth: existing.salesGrowth,
        profitGrowth: existing.profitGrowth,
        dividendYield: existing.dividendYield,
        price: existing.price,
        high52Week: existing.high52Week,
      };
    }

    const seed = hashSeed(symbol.toUpperCase());
    const price = round(between(seed * 0.11, 120, 4200));
    const marketCapBn = round(between(seed * 0.19, 220, 4200));
    const sectorPool = ['Industrials', 'Financials', 'Technology', 'Pharma', 'Consumer', 'Energy'];
    const sector = sectorPool[Math.floor(seededUnit(seed * 0.27) * sectorPool.length)] ?? 'Diversified';

    return {
      ...DEFAULT_PROFILE,
      symbol: symbol.toUpperCase(),
      name: `${symbol.toUpperCase()} Limited`,
      sector,
      industry: `${sector} Businesses`,
      description: `${symbol.toUpperCase()} Limited is a synthetic fallback profile used to keep the stock workstation stable when direct exchange metadata is not available.`,
      marketCapBn,
      marketCap: marketCapBucket(marketCapBn),
      price,
      pe: round(between(seed * 0.31, 9, 32)),
      roe: round(between(seed * 0.37, 10, 28)),
      debtToEquity: round(between(seed * 0.41, 0.05, 1.1)),
      salesGrowth: round(between(seed * 0.47, 5, 24)),
      profitGrowth: round(between(seed * 0.53, 4, 27)),
      dividendYield: round(between(seed * 0.59, 0.2, 3.4)),
      high52Week: round(price * (1 + between(seed * 0.61, 0.05, 0.22))),
    };
  }

  buildStockDetail(
    profile: BaseProfile,
    marketQuote?: {
      price?: number;
      changePercent?: number;
      volume?: number;
      high52Week?: number;
    },
    liveCandles?: Partial<Record<'1D' | '1W' | '1M', CandlePoint[]>>
  ): StockDetailPayload {
    const latestPrice = round(marketQuote?.price ?? profile.price);
    const dailyCandles =
      liveCandles?.['1D'] && liveCandles['1D'].length >= 20
        ? normalizeCandles(liveCandles['1D'])
        : generateSyntheticCandles(
            profile.symbol,
            latestPrice,
            48,
            1,
            marketQuote?.changePercent ?? between(hashSeed(profile.symbol) * 0.71, -4.8, 5.6),
            Math.max(profile.marketCapBn * 1800, 150000)
          );
    const weeklyCandles =
      liveCandles?.['1W'] && liveCandles['1W'].length >= 12
        ? normalizeCandles(liveCandles['1W'])
        : generateSyntheticCandles(
            profile.symbol,
            latestPrice,
            52,
            7,
            between(hashSeed(profile.symbol) * 0.83, -9, 16),
            Math.max(profile.marketCapBn * 900, 120000)
          );
    const monthlyCandles =
      liveCandles?.['1M'] && liveCandles['1M'].length >= 8
        ? normalizeCandles(liveCandles['1M'])
        : generateSyntheticCandles(
            profile.symbol,
            latestPrice,
            24,
            30,
            between(hashSeed(profile.symbol) * 0.97, -12, 22),
            Math.max(profile.marketCapBn * 700, 90000)
          );

    const dailyBundle = toChartBundle(dailyCandles);
    const weeklyBundle = toChartBundle(weeklyCandles);
    const monthlyBundle = toChartBundle(monthlyCandles);
    const latestDaily = dailyCandles[dailyCandles.length - 1];
    const previousDaily = dailyCandles[dailyCandles.length - 2] ?? latestDaily;
    const price = marketQuote?.price ?? latestDaily.close;
    const change = round(price - previousDaily.close);
    const changePercent = round(previousDaily.close !== 0 ? (change / previousDaily.close) * 100 : 0);
    const high52Week = round(
      Math.max(
        marketQuote?.high52Week ?? 0,
        profile.high52Week,
        ...weeklyCandles.map((candle) => candle.high)
      )
    );
    const nearATH = price >= high52Week * 0.985;
    const volume = Math.round(marketQuote?.volume ?? latestDaily.volume);
    const latestRsi = dailyBundle.indicators.rsi[dailyBundle.indicators.rsi.length - 1]?.value ?? 50;
    const latestMacd = dailyBundle.indicators.macd[dailyBundle.indicators.macd.length - 1]?.value ?? 0;
    const latestEma = dailyBundle.indicators.ema20[dailyBundle.indicators.ema20.length - 1]?.value ?? price;
    const distanceFromAth = ((high52Week - price) / high52Week) * 100;
    const patterns =
      changePercent >= 2.2
        ? [
            {
              type: 'VOLATILITY CONTRACTION',
              strength: 'Strong' as const,
              description: 'Price is pressing higher with controlled pullbacks, which is healthier than a straight vertical move.',
            },
            {
              type: 'MOMENTUM CONTINUATION',
              strength: nearATH ? 'Strong' as const : 'Moderate' as const,
              description: nearATH
                ? 'The stock is holding close to its 52-week high, a classic hallmark of leadership.'
                : 'The stock is showing leadership but still needs a cleaner breakout confirmation.',
            },
          ]
        : changePercent <= -2
          ? [
              {
                type: 'DISTRIBUTION PRESSURE',
                strength: 'Moderate' as const,
                description: 'Recent closes show supply pressure and weaker follow-through on up days.',
              },
            ]
          : [
              {
                type: 'BASE BUILDING',
                strength: distanceFromAth <= 8 ? 'Moderate' as const : 'Weak' as const,
                description: 'The stock is trading in a balanced range and may need either volume expansion or a decisive catalyst.',
              },
            ];

    return {
      symbol: profile.symbol,
      name: profile.name,
      price,
      change,
      changePercent,
      volume,
      marketCap: profile.marketCap,
      exchange: profile.exchange,
      bullish: change >= 0,
      nearATH,
      high52Week,
      index: profile.index,
      sector: profile.sector,
      industry: profile.industry,
      dailyData: dailyCandles,
      weeklyData: weeklyCandles,
      monthlyData: monthlyCandles,
      timeframes: {
        '1D': dailyBundle,
        '1W': weeklyBundle,
        '1M': monthlyBundle,
      },
      rsi: latestRsi,
      macd: latestMacd,
      ema20: latestEma,
      support: dailyBundle.levels.support,
      resistance: dailyBundle.levels.resistance,
      patterns,
      fundamental: {
        marketCap: Math.round(profile.marketCapBn * 1_000_000_000),
        pe: profile.pe,
        pb: round(clamp(profile.pe / Math.max(profile.roe / 5.5, 1.2), 1, 9)),
        dividendYield: profile.dividendYield,
        roe: profile.roe,
        debtEquity: profile.debtToEquity,
        eps: round(price / Math.max(profile.pe, 1)),
        description: profile.description,
        sector: profile.sector,
        industry: profile.industry,
        salesGrowth: profile.salesGrowth,
        profitGrowth: profile.profitGrowth,
      },
    };
  }
}

export default new StockProfileService();
