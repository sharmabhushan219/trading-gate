import { Op } from 'sequelize';
import JournalEntryModel, {
  type JournalSellReason,
  type JournalSellSource,
} from '../../models/journal-entry.model.js';
import PortfolioSnapshotModel, {
  type SnapshotKind,
} from '../../models/portfolio-snapshot.model.js';

export interface HoldingView {
  symbol: string;
  name: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  investment: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
  exchange: string;
  sector: string;
  productType?: string;
}

export interface PortfolioMetrics {
  totalInvestment: number;
  currentValue: number;
  totalPnL: number;
  totalPnLPercent: number;
  holdingsCount: number;
  realisedPnL: number;
  netPnL: number;
  standing: 'PROFIT' | 'LOSS' | 'BREAKEVEN';
}

export interface JournalEntryInput {
  userId: string;
  symbol: string;
  name: string;
  exchange: string;
  productType: string;
  quantity: number;
  averagePrice: number;
  exitPrice: number;
  reason: JournalSellReason;
  source: JournalSellSource;
  soldAt?: Date;
  orderId?: string | null;
  notes?: string | null;
  yesterdayLow?: number | null;
  closePrice?: number | null;
}

const round = (value: number) => Number(value.toFixed(2));

const asNumber = (value: unknown, fallback = 0) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getIstDateKey = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

export const buildHoldingView = (holding: {
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  exchange: string;
  productType?: string;
}) => {
  const investment = asNumber(holding.quantity) * asNumber(holding.averagePrice);
  const currentValue = asNumber(holding.quantity) * asNumber(holding.currentPrice);
  const pnl = currentValue - investment;
  const pnlPercent = investment > 0 ? (pnl / investment) * 100 : 0;

  return {
    symbol: holding.symbol,
    name: holding.name,
    quantity: asNumber(holding.quantity),
    avgPrice: round(asNumber(holding.averagePrice)),
    currentPrice: round(asNumber(holding.currentPrice)),
    investment: round(investment),
    currentValue: round(currentValue),
    pnl: round(pnl),
    pnlPercent: round(pnlPercent),
    exchange: holding.exchange,
    sector: '',
    productType: holding.productType,
  } satisfies HoldingView;
};

export const buildPortfolioMetrics = async (
  userId: string,
  holdings: HoldingView[]
): Promise<PortfolioMetrics> => {
  const realisedPnL =
    (await JournalEntryModel.sum('realisedPnL', {
      where: { userId },
    })) ?? 0;

  const totalInvestment = holdings.reduce((sum, holding) => sum + holding.investment, 0);
  const currentValue = holdings.reduce((sum, holding) => sum + holding.currentValue, 0);
  const totalPnL = currentValue - totalInvestment;
  const netPnL = totalPnL + realisedPnL;

  return {
    totalInvestment: round(totalInvestment),
    currentValue: round(currentValue),
    totalPnL: round(totalPnL),
    totalPnLPercent: round(totalInvestment > 0 ? (totalPnL / totalInvestment) * 100 : 0),
    holdingsCount: holdings.length,
    realisedPnL: round(realisedPnL),
    netPnL: round(netPnL),
    standing: netPnL > 0 ? 'PROFIT' : netPnL < 0 ? 'LOSS' : 'BREAKEVEN',
  };
};

export const savePortfolioSnapshot = async (
  userId: string,
  metrics: PortfolioMetrics,
  kind: SnapshotKind,
  snapshotAt = new Date()
) => {
  const snapshotDate = getIstDateKey(snapshotAt);

  return PortfolioSnapshotModel.create({
    userId,
    snapshotDate,
    snapshotAt,
    kind,
    totalInvestment: metrics.totalInvestment,
    currentValue: metrics.currentValue,
    unrealisedPnL: metrics.totalPnL,
    realisedPnL: metrics.realisedPnL,
    netPnL: metrics.netPnL,
    holdingsCount: metrics.holdingsCount,
  });
};

export const recordJournalEntry = async (input: JournalEntryInput) => {
  const investedAmount = input.quantity * input.averagePrice;
  const realisedAmount = input.quantity * input.exitPrice;
  const realisedPnL = realisedAmount - investedAmount;
  const realisedPnLPercent = investedAmount > 0 ? (realisedPnL / investedAmount) * 100 : 0;

  return JournalEntryModel.create({
    userId: input.userId,
    symbol: input.symbol,
    name: input.name,
    exchange: input.exchange,
    productType: input.productType,
    quantity: input.quantity,
    averagePrice: round(input.averagePrice),
    exitPrice: round(input.exitPrice),
    investedAmount: round(investedAmount),
    realisedAmount: round(realisedAmount),
    realisedPnL: round(realisedPnL),
    realisedPnLPercent: round(realisedPnLPercent),
    reason: input.reason,
    source: input.source,
    orderId: input.orderId ?? null,
    notes: input.notes ?? null,
    yesterdayLow: input.yesterdayLow ?? null,
    closePrice: input.closePrice ?? null,
    soldAt: input.soldAt ?? new Date(),
  });
};

export const getJournalEntriesForUser = async (userId: string) =>
  JournalEntryModel.findAll({
    where: { userId },
    order: [['soldAt', 'DESC']],
  });

export const buildJournalCsv = async (userId: string) => {
  const entries = await getJournalEntriesForUser(userId);
  const header = [
    'Sold At',
    'Symbol',
    'Name',
    'Exchange',
    'Product Type',
    'Quantity',
    'Average Price',
    'Exit Price',
    'Invested Amount',
    'Realised Amount',
    'Realised PnL',
    'Realised PnL Percent',
    'Reason',
    'Source',
    'Yesterday Low',
    'Close Price',
    'Order ID',
  ];

  const rows = entries.map((entry) => [
    entry.soldAt.toISOString(),
    entry.symbol,
    entry.name,
    entry.exchange,
    entry.productType,
    entry.quantity,
    entry.averagePrice,
    entry.exitPrice,
    entry.investedAmount,
    entry.realisedAmount,
    entry.realisedPnL,
    entry.realisedPnLPercent,
    entry.reason,
    entry.source,
    entry.yesterdayLow ?? '',
    entry.closePrice ?? '',
    entry.orderId ?? '',
  ]);

  return [header, ...rows]
    .map((row) =>
      row
        .map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
};

export const buildPortfolioAnalytics = async (userId: string) => {
  const [entries, snapshots] = await Promise.all([
    getJournalEntriesForUser(userId),
    PortfolioSnapshotModel.findAll({
      where: {
        userId,
        snapshotAt: {
          [Op.gte]: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
        },
      },
      order: [['snapshotAt', 'ASC']],
    }),
  ]);

  const realisedPnL = entries.reduce((sum, entry) => sum + entry.realisedPnL, 0);
  const wins = entries.filter((entry) => entry.realisedPnL > 0);
  const losses = entries.filter((entry) => entry.realisedPnL < 0);
  const autoSells = entries.filter((entry) => entry.source === 'AUTO');
  const recentSnapshot = snapshots[snapshots.length - 1];
  const averageWin = wins.length
    ? wins.reduce((sum, entry) => sum + entry.realisedPnL, 0) / wins.length
    : 0;
  const averageLoss = losses.length
    ? Math.abs(losses.reduce((sum, entry) => sum + entry.realisedPnL, 0) / losses.length)
    : 0;
  const expectancy =
    entries.length > 0 ? realisedPnL / entries.length : 0;

  const reasonBreakdown = Object.entries(
    entries.reduce<Record<string, { count: number; pnl: number }>>((acc, entry) => {
      const bucket = acc[entry.reason] ?? { count: 0, pnl: 0 };
      bucket.count += 1;
      bucket.pnl += entry.realisedPnL;
      acc[entry.reason] = bucket;
      return acc;
    }, {})
  ).map(([reason, value]) => ({
    reason,
    count: value.count,
    pnl: round(value.pnl),
  }));

  const dayBreakdown = Object.entries(
    entries.reduce<Record<string, { count: number; pnl: number }>>((acc, entry) => {
      const day = new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        timeZone: 'Asia/Kolkata',
      }).format(entry.soldAt);
      const bucket = acc[day] ?? { count: 0, pnl: 0 };
      bucket.count += 1;
      bucket.pnl += entry.realisedPnL;
      acc[day] = bucket;
      return acc;
    }, {})
  ).map(([day, value]) => ({
    day,
    count: value.count,
    pnl: round(value.pnl),
  }));

  const realisedCurve = entries
    .slice()
    .sort((a, b) => a.soldAt.getTime() - b.soldAt.getTime())
    .reduce<{ date: string; value: number }[]>((curve, entry) => {
      const date = getIstDateKey(entry.soldAt);
      const lastValue = curve[curve.length - 1]?.value ?? 0;
      curve.push({
        date,
        value: round(lastValue + entry.realisedPnL),
      });
      return curve;
    }, []);

  const unrealisedCurve = snapshots.map((snapshot) => ({
    date: getIstDateKey(snapshot.snapshotAt),
    value: round(snapshot.unrealisedPnL),
  }));

  return {
    summary: {
      realisedPnL: round(realisedPnL),
      tradeCount: entries.length,
      winRate: round(entries.length ? (wins.length / entries.length) * 100 : 0),
      averageWin: round(averageWin),
      averageLoss: round(averageLoss),
      expectancy: round(expectancy),
      autoSellRate: round(entries.length ? (autoSells.length / entries.length) * 100 : 0),
      currentUnrealisedPnL: round(recentSnapshot?.unrealisedPnL ?? 0),
      currentNetPnL: round(recentSnapshot?.netPnL ?? realisedPnL),
    },
    reasons: reasonBreakdown,
    byDay: dayBreakdown,
    realisedCurve,
    unrealisedCurve,
    entries: entries.map((entry) => ({
      id: entry.id,
      symbol: entry.symbol,
      name: entry.name,
      quantity: entry.quantity,
      averagePrice: entry.averagePrice,
      exitPrice: entry.exitPrice,
      realisedPnL: round(entry.realisedPnL),
      realisedPnLPercent: round(entry.realisedPnLPercent),
      reason: entry.reason,
      source: entry.source,
      soldAt: entry.soldAt,
      exchange: entry.exchange,
      productType: entry.productType,
    })),
  };
};
