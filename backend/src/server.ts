import Hapi from '@hapi/hapi';
import fs from 'fs';
import { promises as fsPromises } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID as generateId } from 'crypto';
import angelService from './services/angel/angel.service.js';
import { evaluateGate } from './services/rules/rules.engine.js';
import orderService from './services/angel/order.service.js';
import { calculateEMA, calculateMACD } from './services/indicators/macd.service.js';
import { calculateRSI } from './services/indicators/rsi.service.js';
import { connectDatabase } from './lib/database.js';
import TradeModel from './models/trade.model.js';

interface Trade {
  id: string;
  direction: 'LONG' | 'SHORT';
  symbol: string;
  entryPrice: number;
  stopLoss: number;
  target: number;
  quantity: number;
  timestamp: string;
  status: 'OPEN' | 'CLOSED';
  isPaper: boolean;
  exitPrice?: number;
  pnl?: number;
  token?: string;
  stopLossPrice?: number; // Add this field
  niftyEntryPrice?: number;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const resolveExistingPath = (...candidatePaths: string[]) => {
  for (const candidatePath of candidatePaths) {
    const resolvedPath = path.resolve(__dirname, candidatePath);
    if (fs.existsSync(resolvedPath)) {
      return resolvedPath;
    }
  }

  return path.resolve(__dirname, candidatePaths[0]);
};

const LEGACY_TRADES_FILE = resolveExistingPath('../trades.json', '../../trades.json');
const FRONTEND_DIST_DIR = resolveExistingPath('../../frontend/dist', '../../../frontend/dist');
const FRONTEND_INDEX_FILE = path.join(FRONTEND_DIST_DIR, 'index.html');
const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const frontendBuildExists = () =>
  fs.existsSync(FRONTEND_DIST_DIR) && fs.existsSync(FRONTEND_INDEX_FILE);

const resolveFrontendAsset = (requestedPath: string) => {
  const normalizedPath = requestedPath.replace(/^\/+/, '') || 'index.html';
  const candidatePath = path.resolve(FRONTEND_DIST_DIR, normalizedPath);
  const relativePath = path.relative(FRONTEND_DIST_DIR, candidatePath);

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return FRONTEND_INDEX_FILE;
  }

  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return candidatePath;
  }

  return FRONTEND_INDEX_FILE;
};

const getMimeType = (filePath: string) =>
  MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';

const toTrade = (trade: TradeModel): Trade => ({
  id: trade.id,
  direction: trade.direction,
  symbol: trade.symbol,
  entryPrice: trade.entryPrice,
  stopLoss: trade.stopLoss,
  target: trade.target,
  quantity: trade.quantity,
  timestamp: trade.timestamp,
  status: trade.status,
  isPaper: trade.isPaper,
  exitPrice: trade.exitPrice ?? undefined,
  pnl: trade.pnl ?? undefined,
  token: trade.token ?? undefined,
  stopLossPrice: trade.stopLossPrice ?? undefined,
  niftyEntryPrice: trade.niftyEntryPrice ?? undefined,
});

const loadLegacyTrades = (): Trade[] => {
  if (!fs.existsSync(LEGACY_TRADES_FILE)) {
    return [];
  }

  try {
    const data = fs.readFileSync(LEGACY_TRADES_FILE, 'utf8');
    const parsedTrades = JSON.parse(data) as Trade[];
    return parsedTrades.map((trade) => ({ ...trade, isPaper: trade.isPaper ?? true }));
  } catch (error) {
    console.error('Error loading legacy trades.json data:', error);
    return [];
  }
};

const bootstrapLegacyTrades = async () => {
  const existingTradeCount = await TradeModel.count();
  if (existingTradeCount > 0) {
    return;
  }

  const legacyTrades = loadLegacyTrades();
  if (legacyTrades.length === 0) {
    return;
  }

  await TradeModel.bulkCreate(legacyTrades);
  console.log(`✅ Imported ${legacyTrades.length} legacy trades from trades.json`);
};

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
  host: process.env.HOST ?? '0.0.0.0',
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
    const entryPrice = await angelService.getQuoteForSymbol(strike.token)

    const trade: Trade = {
      id: generateId(),
      direction,
      symbol: strike.symbol,
      entryPrice: entryPrice,
      stopLoss,
      target,
      quantity: strike.lotsize,
      timestamp: new Date().toISOString(),
      status: 'OPEN',
      isPaper,
      token: strike.token,
      niftyEntryPrice: currentPrice,
      stopLossPrice: stopLoss, // Store the stop loss price
    }

    if (!isPaper) {
      try {
        // 💰 Real trade
        const order = await orderService.placeOrder({
          token: strike.token,
          symbol: strike.symbol,
          quantity: strike.lotsize,
          orderType: 'BUY',
        })
      } catch (error: any) {
        console.error('❌ Real trade execution failed:', error)
        return { success: false, message: `Execution failed: ${error.message || 'API Error'}` }
      }
    }
    
    await TradeModel.create(trade);

    return { 
      success: true, 
      isPaper,
      trade,
      strike,
      message: `📝 ${isPaper ? 'Paper' : 'Real'} trade logged: ${strike.symbol}`
    }
  }
})

// Get trades
hapiServer.route({
  method: 'GET',
  path: '/api/trades',
  handler: async () => {
    const trades = await TradeModel.findAll({
      order: [['timestamp', 'DESC']],
    });

    return Promise.all(
      trades.map(async (trade) => {
        const serializedTrade = toTrade(trade);

        if (serializedTrade.status === 'OPEN' && serializedTrade.token) {
          try {
            const livePrice = await angelService.getQuoteForSymbol(serializedTrade.token);
            // Because you buy options (CE for Long, PE for Short), PnL is always (live - entry) * qty
            const livePnl = (livePrice - serializedTrade.entryPrice) * serializedTrade.quantity;
            return { ...serializedTrade, livePrice, livePnl };
          } catch (error) {
            return serializedTrade;
          }
        }
        return serializedTrade;
      })
    );
  }
})

const getExpiryFromSymbol = (symbol: string): Date | null => {
  const monthMap: { [key:string]: number } = {
    JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
    JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
  };
  // e.g. NIFTY28MAR2422500CE
  const match = symbol.match(/NIFTY(\d{2})([A-Z]{3})(\d{2})/);

  if (!match) return null;

  const day = parseInt(match[1], 10);
  const monthStr = match[2];
  const year = parseInt('20' + match[3], 10);
  const month = monthMap[monthStr];

  if (isNaN(day) || isNaN(year) || month === undefined) {
    return null;
  }
  const expiry = new Date(year, month, day);
  expiry.setHours(23, 59, 59, 999); // Set to end of day
  return expiry;
};

// Close trade
hapiServer.route({
  method: 'POST',
  path: '/api/trades/{id}/close',
  handler: async (request) => {
    const { id } = request.params
    
    const trade = await TradeModel.findByPk(id)
    if (!trade) return { success: false, message: 'Trade not found' }

    if (!trade.token) {
      return { success: false, message: 'This trade is from an old version and cannot be closed automatically.' }
    }

    let exitPrice = 0;
    const expiryDate = getExpiryFromSymbol(trade.symbol);
    const now = new Date();

    if (expiryDate && now > expiryDate) {
      console.log(`Trade symbol ${trade.symbol} has expired. Setting exit price to 0.`);
    } else {
      exitPrice = await angelService.getQuoteForSymbol(trade.token);
    }
    
    // For real trades, we'd check the actual order status
    // For paper trades, this is sufficient

    trade.status = 'CLOSED'
    trade.exitPrice = exitPrice
    // Option buying PnL is always (Exit - Entry) * Quantity, regardless of CE or PE
    trade.pnl = (exitPrice - trade.entryPrice) * trade.quantity

    await trade.save();
    return { success: true, trade: toTrade(trade) }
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

hapiServer.route({
  method: 'GET',
  path: '/{param*}',
  handler: async (request, h) => {
    if (!frontendBuildExists()) {
      return h.response({
        status: 'ok',
        message: 'Frontend build not found. Build the frontend to serve it from the backend.',
      }).code(404);
    }

    const assetPath = resolveFrontendAsset(request.params.param ?? '');
    const fileContents = await fsPromises.readFile(assetPath);

    return h.response(fileContents).type(getMimeType(assetPath));
  }
});

export async function startServer() {
  try {
    await connectDatabase();
    console.log('✅ MySQL connected');
    await bootstrapLegacyTrades();
    await hapiServer.start();
    console.log(`🚀 Server running on port ${process.env.PORT ?? 3001}`);
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }

  void angelService.login()
    .then(() => {
      console.log('✅ AngelOne connected');
    })
    .catch((error) => {
      console.warn('⚠️ AngelOne login failed. API routes that need broker access may be unavailable.', error);
    });
}
