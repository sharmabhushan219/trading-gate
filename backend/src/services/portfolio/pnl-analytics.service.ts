import { Op } from 'sequelize';
import JournalEntryModel from '../../models/journal-entry.model.js';
import Portfolio from '../../models/portfolio.model.js';

export interface MonthlyPnL {
  year: number;
  month: number;
  monthName: string;
  realisedPnL: number;
  realisedPnLPercent: number;
  unrealisedPnL: number;
  totalPnL: number;
  tradesCount: number;
  winCount: number;
  winRate: number;
}

export interface YearlyPnL {
  year: number;
  realisedPnL: number;
  realisedPnLPercent: number;
  unrealisedPnL: number;
  totalPnL: number;
  tradesCount: number;
  winCount: number;
  winRate: number;
}

export interface SectorPnL {
  sector: string;
  realisedPnL: number;
  unrealisedPnL: number;
  totalPnL: number;
  tradesCount: number;
  winCount: number;
  winRate: number;
}

export interface PnLMetrics {
  totalRealisedPnL: number;
  totalUnrealisedPnL: number;
  totalPnL: number;
  totalTrades: number;
  winTrades: number;
  lossTrades: number;
  winRate: number;
  averagePnLPerTrade: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  bestTrade: number;
  worstTrade: number;
}

export interface TradeDetail {
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  exitPrice: number;
  realisedPnL: number;
  realisedPnLPercent: number;
  reason: string;
  source: string;
  soldAt: string;
}

class PnLAnalyticsService {
  private monthNames = [
    '',
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  async getYearlyPnL(userId: string): Promise<YearlyPnL[]> {
    const entries = await JournalEntryModel.findAll({
      where: { userId },
      order: [['soldAt', 'ASC']],
    });

    const byYear = new Map<number, JournalEntryModel[]>();

    for (const entry of entries) {
      const year = new Date(entry.soldAt).getFullYear();
      if (!byYear.has(year)) {
        byYear.set(year, []);
      }
      byYear.get(year)!.push(entry);
    }

    const result: YearlyPnL[] = [];

    for (const [year, yearEntries] of Array.from(byYear.entries()).sort((a, b) => a[0] - b[0])) {
      const realisedPnL = yearEntries.reduce((sum, e) => sum + e.realisedPnL, 0);
      const totalInvested = yearEntries.reduce((sum, e) => sum + e.investedAmount, 0);
      const winCount = yearEntries.filter((e) => e.realisedPnL > 0).length;

      result.push({
        year,
        realisedPnL,
        realisedPnLPercent: totalInvested > 0 ? (realisedPnL / totalInvested) * 100 : 0,
        unrealisedPnL: 0, // Will be calculated from portfolio
        totalPnL: realisedPnL,
        tradesCount: yearEntries.length,
        winCount,
        winRate: yearEntries.length > 0 ? (winCount / yearEntries.length) * 100 : 0,
      });
    }

    // Add unrealised P&L from current portfolio
    await this.addUnrealisedToYearly(userId, result);

    return result;
  }

  async getMonthlyPnL(userId: string, year: number): Promise<MonthlyPnL[]> {
    const entries = await JournalEntryModel.findAll({
      where: { userId },
      order: [['soldAt', 'ASC']],
    });

    // Filter entries for the given year
    const yearEntries = entries.filter((e) => new Date(e.soldAt).getFullYear() === year);

    const byMonth = new Map<number, JournalEntryModel[]>();

    for (let month = 1; month <= 12; month++) {
      byMonth.set(month, []);
    }

    for (const entry of yearEntries) {
      const month = new Date(entry.soldAt).getMonth() + 1;
      const monthEntries = byMonth.get(month) || [];
      monthEntries.push(entry);
      byMonth.set(month, monthEntries);
    }

    const result: MonthlyPnL[] = [];

    for (const [month, monthEntries] of Array.from(byMonth.entries())) {
      const realisedPnL = monthEntries.reduce((sum, e) => sum + e.realisedPnL, 0);
      const totalInvested = monthEntries.reduce((sum, e) => sum + e.investedAmount, 0);
      const winCount = monthEntries.filter((e) => e.realisedPnL > 0).length;

      result.push({
        year,
        month,
        monthName: this.monthNames[month] || '',
        realisedPnL,
        realisedPnLPercent: totalInvested > 0 ? (realisedPnL / totalInvested) * 100 : 0,
        unrealisedPnL: 0,
        totalPnL: realisedPnL,
        tradesCount: monthEntries.length,
        winCount,
        winRate: monthEntries.length > 0 ? (winCount / monthEntries.length) * 100 : 0,
      });
    }

    // Add unrealised P&L from current portfolio for current month
    if (year === new Date().getFullYear()) {
      const currentMonth = new Date().getMonth() + 1;
      const currentMonthData = result.find((m) => m.month === currentMonth);
      if (currentMonthData) {
        const holdings = await Portfolio.findAll({ where: { userId } });
        const unrealisedPnL = holdings.reduce((sum, h) => sum + h.profitLoss, 0);
        currentMonthData.unrealisedPnL = unrealisedPnL;
        currentMonthData.totalPnL = currentMonthData.realisedPnL + unrealisedPnL;
      }
    }

    return result;
  }

  async getSectorPnL(userId: string, year?: number, month?: number): Promise<SectorPnL[]> {
    let whereClause: any = { userId };

    if (year) {
      const startDate = new Date(year, month ? month - 1 : 0, 1);
      const endDate = month
        ? new Date(year, month, 0, 23, 59, 59)
        : new Date(year + 1, 0, 0, 23, 59, 59);

      whereClause.soldAt = {
        [Op.between]: [startDate, endDate],
      };
    }

    const entries = await JournalEntryModel.findAll({
      where: whereClause,
      order: [['soldAt', 'ASC']],
    });

    const bySector = new Map<string, JournalEntryModel[]>();

    for (const entry of entries) {
      const sector = entry.symbol.split('_')[0] || 'OTHER'; // Simplified sector mapping
      if (!bySector.has(sector)) {
        bySector.set(sector, []);
      }
      bySector.get(sector)!.push(entry);
    }

    const result: SectorPnL[] = [];

    for (const [sector, sectorEntries] of Array.from(bySector.entries())) {
      const realisedPnL = sectorEntries.reduce((sum, e) => sum + e.realisedPnL, 0);
      const winCount = sectorEntries.filter((e) => e.realisedPnL > 0).length;

      result.push({
        sector,
        realisedPnL,
        unrealisedPnL: 0,
        totalPnL: realisedPnL,
        tradesCount: sectorEntries.length,
        winCount,
        winRate: sectorEntries.length > 0 ? (winCount / sectorEntries.length) * 100 : 0,
      });
    }

    return result.sort((a, b) => b.realisedPnL - a.realisedPnL);
  }

  async getMetrics(userId: string, year?: number, month?: number): Promise<PnLMetrics> {
    let whereClause: any = { userId };

    if (year) {
      const startDate = new Date(year, month ? month - 1 : 0, 1);
      const endDate = month
        ? new Date(year, month, 0, 23, 59, 59)
        : new Date(year + 1, 0, 0, 23, 59, 59);

      whereClause.soldAt = {
        [Op.between]: [startDate, endDate],
      };
    }

    const entries = await JournalEntryModel.findAll({ where: whereClause });

    if (entries.length === 0) {
      return {
        totalRealisedPnL: 0,
        totalUnrealisedPnL: 0,
        totalPnL: 0,
        totalTrades: 0,
        winTrades: 0,
        lossTrades: 0,
        winRate: 0,
        averagePnLPerTrade: 0,
        averageWin: 0,
        averageLoss: 0,
        profitFactor: 0,
        bestTrade: 0,
        worstTrade: 0,
      };
    }

    const totalRealisedPnL = entries.reduce((sum, e) => sum + e.realisedPnL, 0);
    const winTrades = entries.filter((e) => e.realisedPnL > 0).length;
    const lossTrades = entries.filter((e) => e.realisedPnL < 0).length;
    const winPnL = entries.filter((e) => e.realisedPnL > 0).reduce((sum, e) => sum + e.realisedPnL, 0);
    const lossPnL = Math.abs(
      entries.filter((e) => e.realisedPnL < 0).reduce((sum, e) => sum + e.realisedPnL, 0)
    );

    // Get unrealised P&L
    const holdings = await Portfolio.findAll({ where: { userId } });
    const totalUnrealisedPnL = holdings.reduce((sum, h) => sum + h.profitLoss, 0);

    return {
      totalRealisedPnL,
      totalUnrealisedPnL,
      totalPnL: totalRealisedPnL + totalUnrealisedPnL,
      totalTrades: entries.length,
      winTrades,
      lossTrades,
      winRate: (winTrades / entries.length) * 100,
      averagePnLPerTrade: totalRealisedPnL / entries.length,
      averageWin: winTrades > 0 ? winPnL / winTrades : 0,
      averageLoss: lossTrades > 0 ? lossPnL / lossTrades : 0,
      profitFactor: lossPnL > 0 ? winPnL / lossPnL : winPnL > 0 ? Infinity : 0,
      bestTrade: Math.max(...entries.map((e) => e.realisedPnL), 0),
      worstTrade: Math.min(...entries.map((e) => e.realisedPnL), 0),
    };
  }

  async getTradeDetails(userId: string, year?: number, month?: number): Promise<TradeDetail[]> {
    let whereClause: any = { userId };

    if (year) {
      const startDate = new Date(year, month ? month - 1 : 0, 1);
      const endDate = month
        ? new Date(year, month, 0, 23, 59, 59)
        : new Date(year + 1, 0, 0, 23, 59, 59);

      whereClause.soldAt = {
        [Op.between]: [startDate, endDate],
      };
    }

    const entries = await JournalEntryModel.findAll({
      where: whereClause,
      order: [['soldAt', 'DESC']],
    });

    return entries.map((e) => ({
      symbol: e.symbol,
      name: e.name,
      quantity: e.quantity,
      averagePrice: e.averagePrice,
      exitPrice: e.exitPrice,
      realisedPnL: e.realisedPnL,
      realisedPnLPercent: e.realisedPnLPercent,
      reason: e.reason,
      source: e.source,
      soldAt: new Date(e.soldAt).toISOString().slice(0, 10),
    }));
  }

  async exportToCSV(userId: string, year?: number, month?: number): Promise<string> {
    const details = await this.getTradeDetails(userId, year, month);
    const metrics = await this.getMetrics(userId, year, month);

    const headers = [
      'Symbol',
      'Name',
      'Quantity',
      'Average Price',
      'Exit Price',
      'Realised P&L',
      'Realised %',
      'Reason',
      'Source',
      'Sold At',
    ];

    const rows = details.map((d) => [
      d.symbol,
      d.name,
      d.quantity,
      d.averagePrice.toFixed(2),
      d.exitPrice.toFixed(2),
      d.realisedPnL.toFixed(2),
      d.realisedPnLPercent.toFixed(2),
      d.reason,
      d.source,
      d.soldAt,
    ]);

    const csv = [
      [
        `Trade Journal Export - ${year || 'All'} ${month ? this.monthNames[month] || '' : ''}`,
      ],
      [],
      ['Metrics Summary'],
      [
        'Total Realised P&L',
        'Total Unrealised P&L',
        'Total P&L',
        'Win Rate %',
        'Profit Factor',
        'Average P&L Per Trade',
      ],
      [
        metrics.totalRealisedPnL.toFixed(2),
        metrics.totalUnrealisedPnL.toFixed(2),
        metrics.totalPnL.toFixed(2),
        metrics.winRate.toFixed(2),
        metrics.profitFactor.toFixed(2),
        metrics.averagePnLPerTrade.toFixed(2),
      ],
      [],
      headers,
      ...rows,
    ]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

    return csv;
  }

  private async addUnrealisedToYearly(userId: string, yearly: YearlyPnL[]): Promise<void> {
    const currentYear = new Date().getFullYear();
    const currentYearData = yearly.find((y) => y.year === currentYear);

    if (currentYearData) {
      const holdings = await Portfolio.findAll({ where: { userId } });
      const unrealisedPnL = holdings.reduce((sum, h) => sum + h.profitLoss, 0);
      currentYearData.unrealisedPnL = unrealisedPnL;
      currentYearData.totalPnL = currentYearData.realisedPnL + unrealisedPnL;
    }
  }
}

export default new PnLAnalyticsService();
