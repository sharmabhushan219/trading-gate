import User from '../../models/user.model.js';
import Portfolio from '../../models/portfolio.model.js';
import AutoSellRunModel, {
  type AutoSellRunStage,
} from '../../models/auto-sell-run.model.js';
import angelService from '../angel/angel.service.js';
import instrumentService from '../angel/instrument.service.js';
import orderService from '../angel/order.service.js';
import {
  buildHoldingView,
  buildPortfolioMetrics,
  getIstDateKey,
  recordJournalEntry,
  savePortfolioSnapshot,
} from './portfolio-intelligence.service.js';

const getRangeStart = (days = 14) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

const formatAngelDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day} 09:15`;
};

class AutoSellService {
  async refreshPortfolioForUser(user: User) {
    if (!angelService.getJwtToken(user.username)) {
      await angelService.login(
        user.username,
        user.angelClientId,
        user.angelPin,
        user.angelTotpSecret || undefined,
        user.angelApiKey || undefined
      );
    }

    const holdings = await angelService.getPortfolioHoldings(
      user.username,
      user.angelApiKey || undefined
    );

    await Portfolio.destroy({ where: { userId: user.id } });

    for (const holding of holdings) {
      const symbol = holding.tradingsymbol || holding.tradingSymbol || holding.symbol || '';
      const avgPrice = Number(holding.averageprice || holding.avgPrice || holding.averagePrice || 0);
      const currentPrice = Number(holding.ltp || holding.lastPrice || 0);
      const quantity = Number(holding.quantity || 0);

      await Portfolio.create({
        userId: user.id,
        symbol,
        name: holding.companyname || holding.companyName || symbol,
        quantity,
        averagePrice: avgPrice,
        currentPrice,
        totalValue: quantity * currentPrice,
        profitLoss: quantity * (currentPrice - avgPrice),
        profitLossPercentage: avgPrice > 0 ? ((currentPrice - avgPrice) / avgPrice) * 100 : 0,
        exchange: holding.exchange || 'NSE',
        productType: holding.product || 'DELIVERY',
      });
    }

    return holdings;
  }

  async evaluateAllUsers(stage: AutoSellRunStage) {
    const users = await User.findAll();

    for (const user of users) {
      try {
        await this.evaluateUser(user, stage);
      } catch (error) {
        console.error(`❌ Auto-sell ${stage} failed for ${user.username}:`, error);
      }
    }
  }

  async evaluateUser(user: User, stage: AutoSellRunStage) {
    const holdings = await this.refreshPortfolioForUser(user);
    const holdingViews = holdings
      .filter((holding: any) => Number(holding.quantity || 0) > 0)
      .map((holding: any) =>
        buildHoldingView({
          symbol: holding.tradingsymbol || holding.tradingSymbol || holding.symbol || '',
          name: holding.companyname || holding.companyName || holding.tradingsymbol || holding.symbol || '',
          quantity: Number(holding.quantity || 0),
          averagePrice: Number(holding.averageprice || holding.avgPrice || holding.averagePrice || 0),
          currentPrice: Number(holding.ltp || holding.lastPrice || 0),
          exchange: holding.exchange || 'NSE',
          productType: holding.product || 'DELIVERY',
        })
      );

    const metrics = await buildPortfolioMetrics(user.id, holdingViews);
    await savePortfolioSnapshot(
      user.id,
      metrics,
      stage === 'PRE_CLOSE_SCAN' ? 'PRE_CLOSE_SCAN' : 'END_OF_DAY'
    );

    for (const holding of holdingViews) {
      await this.evaluateHolding(user, holding, stage);
    }
  }

  private async evaluateHolding(
    user: User,
    holding: ReturnType<typeof buildHoldingView>,
    stage: AutoSellRunStage
  ) {
    const tradeDate = getIstDateKey();
    const existingRun = await AutoSellRunModel.findOne({
      where: {
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
      },
    });

    if (existingRun) {
      return;
    }

    const instrument = await instrumentService.resolveInstrument(holding.symbol, holding.exchange);
    if (!instrument) {
      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'FAILED',
        quantity: holding.quantity,
        executedAt: new Date(),
        message: 'Instrument token not found for symbol.',
      });
      return;
    }

    const candles = await angelService.getCandles(
      user.username,
      instrument.symbol,
      formatAngelDate(getRangeStart()),
      formatAngelDate(new Date()),
      'ONE_DAY',
      user.angelApiKey || undefined,
      instrument.exchange
    );

    const latest = candles[candles.length - 1];
    const previous = candles[candles.length - 2];

    if (!latest || !previous) {
      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'FAILED',
        quantity: holding.quantity,
        executedAt: new Date(),
        message: 'Not enough daily candles to evaluate yesterday-low rule.',
      });
      return;
    }

    const comparisonPrice = stage === 'PRE_CLOSE_SCAN' ? holding.currentPrice : latest.close;
    const breaksYesterdayLow = comparisonPrice < previous.low;

    if (!breaksYesterdayLow) {
      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'SKIPPED',
        triggerPrice: comparisonPrice,
        yesterdayLow: previous.low,
        closePrice: latest.close,
        quantity: holding.quantity,
        executedAt: new Date(),
        message: 'Rule not triggered.',
      });
      return;
    }

    if (stage === 'PRE_CLOSE_SCAN') {
      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'ARMED',
        triggerPrice: comparisonPrice,
        yesterdayLow: previous.low,
        closePrice: latest.close,
        quantity: holding.quantity,
        executedAt: new Date(),
        message: 'Rule armed during the 3 PM scan. Awaiting close confirmation.',
      });
      return;
    }

    try {
      const order = await orderService.placeOrder(user.username, {
        token: instrument.token,
        symbol: instrument.symbol,
        quantity: holding.quantity,
        orderType: 'SELL',
        exchange: instrument.exchange,
        productType: holding.productType || 'DELIVERY',
        apiKey: user.angelApiKey || undefined,
      });

      const journalEntry = await recordJournalEntry({
        userId: user.id,
        symbol: holding.symbol,
        name: holding.name,
        exchange: holding.exchange,
        productType: holding.productType || 'DELIVERY',
        quantity: holding.quantity,
        averagePrice: holding.avgPrice,
        exitPrice: latest.close,
        reason: 'AUTO_CLOSE_BELOW_YESTERDAY_LOW',
        source: 'AUTO',
        orderId: order.orderId,
        yesterdayLow: previous.low,
        closePrice: latest.close,
        notes: 'Automatically sold after confirmed daily close below the previous day low.',
      });

      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'EXECUTED',
        triggerPrice: comparisonPrice,
        yesterdayLow: previous.low,
        closePrice: latest.close,
        quantity: holding.quantity,
        orderId: order.orderId,
        journalEntryId: journalEntry.id,
        executedAt: new Date(),
        message: 'Sell order executed after close confirmation.',
      });
    } catch (error) {
      await AutoSellRunModel.create({
        userId: user.id,
        symbol: holding.symbol,
        tradeDate,
        stage,
        status: 'FAILED',
        triggerPrice: comparisonPrice,
        yesterdayLow: previous.low,
        closePrice: latest.close,
        quantity: holding.quantity,
        executedAt: new Date(),
        message: error instanceof Error ? error.message : 'Unknown auto-sell error.',
      });
    }
  }
}

export default new AutoSellService();
