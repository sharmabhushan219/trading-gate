import Hapi from '@hapi/hapi';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import angelService from './services/angel/angel.service.js';
import { evaluateGate } from './services/rules/rules.engine.js';
import orderService from './services/angel/order.service.js';
import { calculateEMA, calculateMACD } from './services/indicators/macd.service.js';
import { calculateRSI } from './services/indicators/rsi.service.js';

// In-memory paper trades store
interface PaperTrade {
  id: string
  direction: 'LONG' | 'SHORT'
  symbol: string
  entryPrice: number
  stopLoss: number
  target: number
  quantity: number
  timestamp: string
  status: 'OPEN' | 'CLOSED'
  exitPrice?: number
  pnl?: number
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TRADES_FILE = path.join(__dirname, '../trades.json');

const loadTrades = (): PaperTrade[] => {
  try {
    if (fs.existsSync(TRADES_FILE)) {
      const data = fs.readFileSync(TRADES_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading trades:', error);
  }
  return [];
};

const saveTrades = (trades: PaperTrade[]) => {
  try {
    fs.writeFileSync(TRADES_FILE, JSON.stringify(trades, null, 2));
  } catch (error) {
    console.error('Error saving trades:', error);
  }
};

const paperTrades: PaperTrade[] = loadTrades();

const formatDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

const getFromDate = () => {
  return new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000)
}

const getCandlesForAnalysis = async () => {
  const now = new Date();
  const from = getFromDate();
  console.log('Fetching from:', formatDate(from), 'to:', formatDate(now))
  const candles = await angelService.getCandles(
    formatDate(from),
    formatDate(now)
  );
  console.log('Candles received:', candles.length)
  return candles;
}

const hapiServer = Hapi.server({
  port: process.env.PORT ?? 3001,
  host: 'localhost',
  routes: {
    cors: { origin: ['*'] }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/price',
  handler: async () => {
    const quote = await angelService.getQuote()
    return { price: quote }
  }
})

hapiServer.route({
  method: 'GET',
  path: '/health',
  handler: () => ({ status: 'ok' })
});

hapiServer.route({
  method: 'GET',
  path: '/api/gate',
  handler: async () => {
    try {
      const candles = await getCandlesForAnalysis() // 👈 shared
      if (!candles || candles.length === 0) {
        return { success: false, status: 'LOCKED', message: 'No candle data available' };
      }
      return evaluateGate(candles);
    } catch (error) {
      console.error('❌ Error in /api/gate:', error);
      return { success: false, status: 'LOCKED', message: `Analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/trade',
  handler: async (request) => {
    const { direction, currentPrice, stopLoss, target, isPaper } = request.payload as {
      direction: 'LONG' | 'SHORT'
      currentPrice: number
      stopLoss: number
      target: number
      isPaper: boolean
    }

    // Market hours check
    const now = new Date()
    const totalMinutes = now.getHours() * 60 + now.getMinutes()
    if (totalMinutes < 555 || totalMinutes > 930) {
      return { success: false, message: '⛔ Market is closed!' }
    }

    // Find OTM strike
    const strike = await orderService.findOTMStrike(direction, currentPrice)

    if (isPaper) {
      // 📝 Paper trade — no real order
      const trade: PaperTrade = {
        id: Date.now().toString(),
        direction,
        symbol: strike.symbol,
        entryPrice: currentPrice,
        stopLoss,
        target,
        quantity: strike.lotsize,
        timestamp: new Date().toISOString(),
        status: 'OPEN'
      }
      paperTrades.push(trade)
      return { 
        success: true, 
        isPaper: true,
        trade,
        strike,
        message: `📝 Paper trade logged: ${strike.symbol}`
      }
    }

    // 💰 Real trade
    const order = await orderService.placeOrder({
      token: strike.token,
      symbol: strike.symbol,
      quantity: strike.lotsize,
      orderType: 'BUY',
    })

    return { success: true, isPaper: false, order, strike }
  }
})

// Get paper trades
hapiServer.route({
  method: 'GET',
  path: '/api/paper-trades',
  handler: () => paperTrades
})

// Close paper trade
hapiServer.route({
  method: 'POST',
  path: '/api/paper-trades/{id}/close',
  handler: async (request) => {
    const { id } = request.params
    const { exitPrice } = request.payload as { exitPrice: number }
    
    const trade = paperTrades.find(t => t.id === id)
    if (!trade) return { success: false, message: 'Trade not found' }

    trade.status = 'CLOSED'
    trade.exitPrice = exitPrice
    trade.pnl = trade.direction === 'LONG'
      ? (exitPrice - trade.entryPrice) * trade.quantity
      : (trade.entryPrice - exitPrice) * trade.quantity

    saveTrades(paperTrades)
    return { success: true, trade }
  }
})

hapiServer.route({
  method: 'GET',
  path: '/api/chart',
  handler: async () => {
    try {
      const candles = await getCandlesForAnalysis()

      if (!candles || candles.length === 0) {
        return { success: false, message: 'No candle data available', error: 'NO_DATA' };
      }

      const closes = candles.map(c => c.close);

      // Calculate indicators
      const ema20 = calculateEMA(closes, 20);
      const rsi = calculateRSI(closes);
      const { macdLine, signalLine } = calculateMACD(closes);

      // Align all arrays to same length as candles
      const offset = candles.length - ema20.length;

      return {
        candles,
        indicators: {
          ema20: ema20.map((v, i) => ({
            timestamp: candles[i + offset].timestamp,
            value: v
          })),
          rsi: rsi.map((v, i) => ({
            timestamp: candles[i + (candles.length - rsi.length)].timestamp,
            value: v
          })),
          macd: macdLine.map((v, i) => ({
            timestamp: candles[i + (candles.length - macdLine.length)].timestamp,
            value: v,
            signal: signalLine[i] ?? null
          }))
        },
        levels: {
          resistance: Math.max(...candles.slice(-22, -2).map(c => c.high)),
          support: Math.min(...candles.slice(-22, -2).map(c => c.low))
        }
      };
    } catch (error) {
      console.error('❌ Error in /api/chart:', error);
      return { success: false, message: `Chart data fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`, error: 'FETCH_FAILED' };
    }
  }
});
export async function startServer() {
  try {
    await angelService.login();
    console.log('✅ AngelOne connected');
    await hapiServer.start();
    console.log(`🚀 Server running on port ${process.env.PORT ?? 3001}`);
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}