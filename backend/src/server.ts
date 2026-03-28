import Hapi from '@hapi/hapi';
import angelService from './services/angel/angel.service.js';
import { evaluateGate } from './services/rules/rules.engine.js';
import orderService from './services/angel/order.service.js';
import { calculateEMA } from './services/indicators/macd.service.js';
import { calculateMACD, calculateRSI } from './services/indicators/rsi.service.js';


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
    try {
      const { direction, currentPrice } = request.payload as {
        direction: 'LONG' | 'SHORT',
        currentPrice: number
      };

      // Input validation
      if (!direction || !currentPrice) {
        return { success: false, message: 'Missing direction or currentPrice' };
      }

      // Safety checks
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const totalMinutes = hours * 60 + minutes;

      // Market hours: 9:15 AM (555) to 3:30 PM (930) IST
      if (totalMinutes < 555 || totalMinutes > 930) {
      return { success: false, message: '⛔ Market is closed!' };
      }

      // Find OTM strike
      const strike = await orderService.findOTMStrike(direction, currentPrice);
      if (!strike) {
        return { success: false, message: 'Could not find suitable OTM strike' };
      }

      // Place order — 1 lot only
      const order = await orderService.placeOrder({
        token: strike.token,
        symbol: strike.symbol,
        quantity: strike.lotsize,
        orderType: 'BUY',
      });

      return { success: true, order, strike };
    } catch (error) {
      console.error('❌ Error in /api/trade:', JSON.stringify(error, null, 2));
      return { success: false, message: `Trade execution failed: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
  }
});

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