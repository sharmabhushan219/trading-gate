import PositionAutoSellRule from '../../models/position-auto-sell-rule.model.js';
import Portfolio from '../../models/portfolio.model.js';
import User from '../../models/user.model.js';
import angelService from '../angel/angel.service.js';
import instrumentService from '../angel/instrument.service.js';
import orderService from '../angel/order.service.js';
import { normalizeSymbol, symbolsMatch } from '../../lib/symbol.js';
import { recordJournalEntry } from './portfolio-intelligence.service.js';

export interface AutoSellExecutionResult {
  success: boolean;
  ruleId: string;
  symbol: string;
  quantity: number;
  orderId?: string;
  executedPrice?: number;
  triggerReason: 'STOP_LOSS' | 'TARGET' | string;
  message: string;
  error?: string;
}

class AutoSellMonitorService {
  private monitoringInterval: NodeJS.Timeout | null = null;
  private isMonitoring = false;

  startMonitoring(): void {
    if (this.isMonitoring) {
      console.log('🔄 Auto-sell monitoring already active');
      return;
    }

    this.isMonitoring = true;
    console.log('✅ Auto-sell monitoring started - checking every 60 seconds');

    this.monitorAllRules().catch((error) => {
      console.error('❌ Error in initial auto-sell check:', error);
    });

    this.monitoringInterval = setInterval(() => {
      this.monitorAllRules().catch((error) => {
        console.error('❌ Error in auto-sell monitoring:', error);
      });
    }, 60000);
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      this.isMonitoring = false;
      console.log('⛔ Auto-sell monitoring stopped');
    }
  }

  private async findPortfolioHolding(userId: string, symbol: string) {
    const rows = await Portfolio.findAll({ where: { userId } });
    return rows.find((row) => symbolsMatch(row.symbol, symbol)) ?? null;
  }

  private async monitorAllRules(): Promise<void> {
    const enabledRules = await PositionAutoSellRule.findAll({
      where: {
        enabled: true,
        triggered: false,
      },
    });

    if (enabledRules.length === 0) {
      return;
    }

    console.log(`🔍 Checking ${enabledRules.length} auto-sell rules...`);

    const userOrdersMap = new Map<string, any[]>();

    for (const rule of enabledRules) {
      try {
        const user = await User.findByPk(rule.userId);
        if (!user) {
          console.log(`⚠️ User not found for rule ${rule.id}`);
          continue;
        }

        // Fetch user's order book once per run to check for broker-side stop loss
        if (!userOrdersMap.has(user.id)) {
          let openOrders: any[] = [];
          if (user.angelClientId && user.angelPin) {
            try {
              if (!angelService.getJwtToken(user.username)) {
                await angelService.login(
                  user.username,
                  user.angelClientId,
                  user.angelPin,
                  user.angelTotpSecret || undefined,
                  user.angelApiKey || undefined
                );
              }
              const orderBook = await angelService.getOrderBook(user.username, user.angelApiKey || undefined);
              openOrders = orderBook.filter(
                (o) =>
                  ['open', 'trigger pending'].includes((o.orderstatus || '').toLowerCase()) &&
                  (o.transactiontype || '').toUpperCase() === 'SELL'
              );
            } catch (error) {
              console.error(`⚠️ Could not fetch order book for user ${user.username}`, error);
            }
          }
          userOrdersMap.set(user.id, openOrders);
        }

        const userOpenOrders = userOrdersMap.get(user.id) || [];
        const hasBrokerStopLoss = userOpenOrders.some((o) => symbolsMatch(o.tradingsymbol, rule.symbol));

        if (hasBrokerStopLoss) {
          console.log(`🛑 Broker stop loss order exists for ${rule.symbol}. Skipping local auto-sell trigger.`);
          continue;
        }

        const currentPrice = await this.getCurrentPrice(user, rule.symbol);
        if (!currentPrice) {
          console.log(`⚠️ Could not fetch price for ${rule.symbol}`);
          continue;
        }

        const isStopLossHit = currentPrice <= parseFloat(rule.stopLoss.toString());
        const isTargetHit = currentPrice >= parseFloat(rule.target.toString());

        if (isStopLossHit || isTargetHit) {
          const triggerReason = isStopLossHit ? 'STOP_LOSS' : 'TARGET';
          console.log(
            `⚡ Trigger detected for ${rule.symbol}: ${triggerReason} (Price: ${currentPrice}, SL: ${rule.stopLoss}, Target: ${rule.target})`
          );

          const result = await this.executeAutoSell(user, rule, currentPrice, triggerReason);
          console.log(`${result.success ? '✅' : '❌'} ${result.message}`);
        } else {
          await PositionAutoSellRule.update({ currentPrice }, { where: { id: rule.id } });
        }
      } catch (error) {
        console.error(`❌ Error processing rule ${rule.id}:`, error);
      }
    }
  }

  private async getCurrentPrice(user: User, symbol: string): Promise<number | null> {
    try {
      const portfolio = await this.findPortfolioHolding(user.id, symbol);
      if (!portfolio) {
        return null;
      }

      let price = Number(portfolio.currentPrice);

      if (user.angelClientId && user.angelPin) {
        try {
          if (!angelService.getJwtToken(user.username)) {
            await angelService.login(
              user.username,
              user.angelClientId,
              user.angelPin,
              user.angelTotpSecret || undefined,
              user.angelApiKey || undefined
            );
          }

          const resolved = await instrumentService.resolveInstrument(
            normalizeSymbol(symbol),
            portfolio.exchange || 'NSE'
          );

          if (resolved) {
            const ltp = await angelService.getQuoteForSymbol(
              user.username,
              resolved.token,
              resolved.exchange,
              user.angelApiKey || undefined
            );
            if (ltp > 0) {
              price = ltp;
              await Portfolio.update({ currentPrice: ltp }, { where: { id: portfolio.id } });
            }
          }
        } catch {
          // Fall back to cached portfolio price.
        }
      }

      return price > 0 ? price : null;
    } catch (error) {
      console.error(`Error getting price for ${symbol}:`, error);
      return null;
    }
  }

  private async executeAutoSell(
    user: User,
    rule: PositionAutoSellRule,
    executedPrice: number,
    triggerReason: string
  ): Promise<AutoSellExecutionResult> {
    try {
      const normalizedSymbol = normalizeSymbol(rule.symbol);
      const portfolio = await this.findPortfolioHolding(user.id, normalizedSymbol);

      let orderId = `AUTO-DRYRUN-${Date.now()}`;

      // Place actual order if user is configured for AngelBroking
      if (user.angelClientId && user.angelPin && portfolio) {
        const resolved = await instrumentService.resolveInstrument(
          normalizedSymbol,
          portfolio.exchange || 'NSE'
        );
        if (resolved) {
          const order = await orderService.placeOrder(user.username, {
            token: resolved.token,
            symbol: resolved.symbol,
            quantity: rule.quantity,
            orderType: 'SELL',
            exchange: resolved.exchange,
            productType: portfolio.productType || 'DELIVERY',
            apiKey: user.angelApiKey || undefined,
          });
          orderId = order.orderId;
        } else {
          throw new Error('Could not resolve instrument to place order');
        }
      }

      await PositionAutoSellRule.update(
        {
          triggered: true,
          triggerReason,
          orderId,
          executedPrice,
          executedAt: new Date(),
        },
        { where: { id: rule.id } }
      );

      if (portfolio) {
        await recordJournalEntry({
          userId: user.id,
          symbol: normalizedSymbol,
          name: portfolio.name,
          exchange: portfolio.exchange,
          productType: portfolio.productType,
          quantity: rule.quantity,
          averagePrice: Number(portfolio.averagePrice),
          exitPrice: executedPrice,
          reason: triggerReason === 'STOP_LOSS' ? 'RISK_EXIT' : 'TARGET_EXIT',
          source: 'AUTO',
          soldAt: new Date(),
          orderId,
          notes: `Auto-sell triggered: ${triggerReason}`,
        });

        if (portfolio.quantity > rule.quantity) {
          await Portfolio.update(
            { quantity: portfolio.quantity - rule.quantity },
            { where: { id: portfolio.id } }
          );
        } else {
          await Portfolio.destroy({ where: { id: portfolio.id } });
        }
      }

      return {
        success: true,
        ruleId: rule.id,
        symbol: normalizedSymbol,
        quantity: rule.quantity,
        orderId,
        executedPrice,
        triggerReason,
        message: `Auto-sell executed: ${normalizedSymbol} x${rule.quantity} @ ₹${executedPrice.toFixed(2)} (${triggerReason})`,
      };
    } catch (error) {
      console.error(`Error executing auto-sell for ${rule.symbol}:`, error);
      return {
        success: false,
        ruleId: rule.id,
        symbol: rule.symbol,
        quantity: rule.quantity,
        triggerReason,
        message: `Error executing auto-sell: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async createRule(
    user: User,
    symbol: string,
    name: string,
    quantity: number,
    currentPrice: number,
    stopLoss: number,
    target: number
  ): Promise<PositionAutoSellRule> {
    return PositionAutoSellRule.create({
      userId: user.id,
      symbol: normalizeSymbol(symbol),
      name,
      quantity,
      currentPrice,
      stopLoss,
      target,
      enabled: true,
      triggered: false,
    } as any);
  }

  async updateRule(
    ruleId: string,
    updates: {
      stopLoss?: number;
      target?: number;
      enabled?: boolean;
      quantity?: number;
    }
  ): Promise<PositionAutoSellRule | null> {
    await PositionAutoSellRule.update(updates, { where: { id: ruleId } });
    return PositionAutoSellRule.findByPk(ruleId);
  }

  async getRulesForUser(userId: string, onlyActive = false): Promise<PositionAutoSellRule[]> {
    const where: any = { userId };
    if (onlyActive) {
      where.enabled = true;
      where.triggered = false;
    }
    return PositionAutoSellRule.findAll({
      where,
      order: [['createdAt', 'DESC']],
    });
  }

  async deleteRule(ruleId: string): Promise<boolean> {
    const result = await PositionAutoSellRule.destroy({ where: { id: ruleId } });
    return result > 0;
  }

  async getRuleById(ruleId: string): Promise<PositionAutoSellRule | null> {
    return PositionAutoSellRule.findByPk(ruleId);
  }
}

export default new AutoSellMonitorService();
