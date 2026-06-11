import User from '../../models/user.model.js';
import JournalEntryModel from '../../models/journal-entry.model.js';
import Portfolio from '../../models/portfolio.model.js';
import angelService from '../angel/angel.service.js';
import instrumentService from '../angel/instrument.service.js';
import { normalizeSymbol, symbolsMatch } from '../../lib/symbol.js';

export interface SyncResult {
  success: boolean;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  message: string;
  lastSyncAt: Date;
  details: {
    symbol: string;
    orderId: string;
    action: 'CREATED' | 'UPDATED' | 'SKIPPED' | 'FAILED';
    reason?: string;
  }[];
}

interface BrokerOrder {
  orderid: string;
  ordertag?: string;
  tradingsymbol?: string;
  quantity?: number;
  price?: number;
  averageprice?: number;
  exchangetradingsymbol?: string;
  exchange?: string;
  producttype?: string;
  ordertype?: string;
  orderstatus?: string;
  updatetime?: string;
  [key: string]: any;
}

class JournalSyncService {
  async syncJournalFromBroker(user: User): Promise<SyncResult> {
    const details: SyncResult['details'] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    try {
      // Ensure AngelOne session
      if (!angelService.getJwtToken(user.username)) {
        await angelService.login(
          user.username,
          user.angelClientId,
          user.angelPin,
          user.angelTotpSecret || undefined,
          user.angelApiKey || undefined
        );
      }

      // Fetch all executed orders from broker
      const brokerOrders = await this.fetchExecutedSellOrders(user);
      console.log(`📊 Fetched ${brokerOrders.length} executed sell orders from AngelOne`);

      // Process each broker order
      for (const order of brokerOrders) {
        try {
          const result = await this.processOrder(user, order);
          details.push(result);
          
          if (result.action === 'CREATED') created++;
          else if (result.action === 'UPDATED') updated++;
          else if (result.action === 'SKIPPED') skipped++;
          else if (result.action === 'FAILED') failed++;
        } catch (error) {
          console.error(`❌ Error processing order ${order.orderid}:`, error);
          details.push({
            symbol: order.tradingsymbol || 'UNKNOWN',
            orderId: order.orderid,
            action: 'FAILED',
            reason: error instanceof Error ? error.message : 'Unknown error',
          });
          failed++;
        }
      }

      console.log(
        `✅ Journal sync complete - Created: ${created}, Updated: ${updated}, Skipped: ${skipped}, Failed: ${failed}`
      );

      return {
        success: true,
        created,
        updated,
        skipped,
        failed,
        message: `Sync complete: ${created} created, ${updated} updated, ${skipped} skipped, ${failed} failed`,
        lastSyncAt: new Date(),
        details,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error during sync';
      console.error('❌ Journal sync failed:', message);
      return {
        success: false,
        created,
        updated,
        skipped,
        failed,
        message: `Sync failed: ${message}`,
        lastSyncAt: new Date(),
        details,
      };
    }
  }

  private async fetchExecutedSellOrders(user: User): Promise<BrokerOrder[]> {
    try {
      const [orderBook, tradeBook] = await Promise.all([
        angelService.getOrderBook(user.username, user.angelApiKey || undefined).catch(() => []),
        angelService.getTradeBook(user.username, user.angelApiKey || undefined).catch(() => []),
      ]);

      const orders = Array.isArray(orderBook) ? orderBook : [];
      const trades = Array.isArray(tradeBook) ? tradeBook : [];

      const combinedData: BrokerOrder[] = [];
      const processedOrderIds = new Set<string>();

      // First process order book (only completed sells)
      for (const order of orders) {
        const status = (order.orderstatus || '').toUpperCase();
        const orderType = (order.ordertype || '').toUpperCase();
        const transactionType = (order.transactiontype || '').toUpperCase();
        if (status === 'COMPLETED' && (orderType === 'SELL' || transactionType === 'SELL')) {
          combinedData.push(order);
          processedOrderIds.add(order.orderid);
        }
      }

      // Then process trade book (only sells not already added)
      for (const trade of trades) {
        const transactionType = (trade.transactiontype || '').toUpperCase();
        if (transactionType === 'SELL' && !processedOrderIds.has(trade.orderid)) {
          combinedData.push(trade);
          processedOrderIds.add(trade.orderid);
        }
      }

      return combinedData;
    } catch (error) {
      console.error('❌ Failed to fetch executed sell orders from AngelOne:', error);
      return [];
    }
  }

  private async processOrder(
    user: User,
    brokerOrder: BrokerOrder
  ): Promise<SyncResult['details'][0]> {
    const symbol = normalizeSymbol(
      brokerOrder.tradingsymbol || brokerOrder.exchangetradingsymbol || ''
    );
    const orderId = brokerOrder.orderid || '';

    if (!symbol || !orderId) {
      return {
        symbol,
        orderId,
        action: 'FAILED',
        reason: 'Missing symbol or order ID',
      };
    }

    // Check if this order already exists in journal
    const existingEntry = await JournalEntryModel.findOne({
      where: {
        userId: user.id,
        brokerOrderId: orderId,
      },
    });

    const exitPrice = Number(brokerOrder.averageprice || brokerOrder.price || brokerOrder.fillprice || 0);
    const quantity = Number(brokerOrder.quantity || brokerOrder.fillsize || brokerOrder.fillshares || 0);

    if (existingEntry) {
      // Update if exit price differs (broker wins)
      if (Math.abs(existingEntry.exitPrice - exitPrice) > 0.01) {
        const oldPrice = existingEntry.exitPrice;
        existingEntry.exitPrice = exitPrice;
        existingEntry.realisedAmount = quantity * exitPrice;
        existingEntry.realisedPnL = existingEntry.realisedAmount - existingEntry.investedAmount;
        existingEntry.realisedPnLPercent =
          (existingEntry.realisedPnL / existingEntry.investedAmount) * 100;
        existingEntry.syncedAt = new Date();
        await existingEntry.save();

        console.log(`✏️ Updated journal entry for ${symbol} (${orderId}): ${oldPrice} → ${exitPrice}`);
        return {
          symbol,
          orderId,
          action: 'UPDATED',
          reason: `Exit price updated: ${oldPrice} → ${exitPrice}`,
        };
      } else {
        return {
          symbol,
          orderId,
          action: 'SKIPPED',
          reason: 'Entry already synced with same exit price',
        };
      }
    }

    const holdings = await Portfolio.findAll({ where: { userId: user.id } });
    const holding = holdings.find((row) => symbolsMatch(row.symbol, symbol)) ?? null;

    if (!holding) {
      return {
        symbol,
        orderId,
        action: 'FAILED',
        reason: 'No portfolio entry found for this symbol',
      };
    }

    // Create new journal entry
    const investedAmount = holding.quantity * holding.averagePrice;
    const realisedAmount = quantity * exitPrice;
    const realisedPnL = realisedAmount - investedAmount;
    const realisedPnLPercent = (realisedPnL / investedAmount) * 100;

    await JournalEntryModel.create({
      userId: user.id,
      symbol,
      name: holding.name,
      exchange: holding.exchange,
      productType: holding.productType,
      quantity,
      averagePrice: holding.averagePrice,
      exitPrice,
      investedAmount,
      realisedAmount,
      realisedPnL,
      realisedPnLPercent,
      reason: 'MANUAL_SELL',
      source: 'AUTO',
      brokerOrderId: orderId,
      syncedFromBroker: true,
      syncedAt: new Date(),
      soldAt: new Date(brokerOrder.updatetime || brokerOrder.filltime || Date.now()),
    });

    console.log(`✅ Created journal entry for ${symbol} (${orderId})`);
    return {
      symbol,
      orderId,
      action: 'CREATED',
      reason: `New entry synced from broker`,
    };
  }

  async getSyncStatus(userId: string): Promise<{ lastSyncAt: Date | null; syncedCount: number }> {
    const lastEntry = await JournalEntryModel.findOne({
      where: { userId, syncedFromBroker: true },
      order: [['syncedAt', 'DESC']],
    });

    const syncedCount = await JournalEntryModel.count({
      where: { userId, syncedFromBroker: true },
    });

    return {
      lastSyncAt: lastEntry?.syncedAt || null,
      syncedCount,
    };
  }
}

export default new JournalSyncService();
