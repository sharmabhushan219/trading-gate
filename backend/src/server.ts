import Hapi from '@hapi/hapi';
import fs from 'fs';
import { promises as fsPromises } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID as generateId, timingSafeEqual } from 'crypto';
import { PassThrough } from 'stream';
import bcrypt from 'bcrypt';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import angelService from './services/angel/angel.service.js';
import {
  evaluateGate,
  type Direction,
  type RuleName,
} from './services/rules/rules.engine.js';
import {
  applyOutcomeLearning,
  classifyOutcome,
  createTradeLearningSnapshot,
} from './services/rules/outcome-learning.service.js';
import orderService from './services/angel/order.service.js';
import { calculateEMA, calculateMACD } from './services/indicators/macd.service.js';
import { calculateRSI } from './services/indicators/rsi.service.js';
import { connectDatabase } from './lib/database.js';
import TradeModel from './models/trade.model.js';
import TradeLearningModel from './models/trade-learning.model.js';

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

const VALID_RULES: RuleName[] = ['trend', 'rsi', 'macd', 'resistance', 'breakout'];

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
const AUTH_TOKEN_TTL = '12h';
const AUTH_LOGIN_PATH = '/api/auth/login';

interface AuthenticatedUser {
  username: string;
}

interface LoginPayload {
  username?: string;
  password?: string;
}

interface DashboardJwtPayload extends JwtPayload {
  sub: string;
}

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

const getIstMinutes = () => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
};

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

const parseSelectedRules = (input: unknown): RuleName[] | undefined => {
  if (typeof input !== 'string') {
    return undefined;
  }

  const parsed = input
    .split(',')
    .map(rule => rule.trim())
    .filter((rule): rule is RuleName => VALID_RULES.includes(rule as RuleName));

  return parsed.length > 0 ? parsed : undefined;
};

const loadLearningSnapshots = async () => {
  const snapshots = await TradeLearningModel.findAll({
    order: [['createdAt', 'DESC']],
    limit: 250,
  });

  return snapshots.map(snapshot => ({
    tradeId: snapshot.tradeId,
    direction: snapshot.direction,
    trendStrength: snapshot.trendStrength,
    rsiStrength: snapshot.rsiStrength,
    macdStrength: snapshot.macdStrength,
    levelPressure: snapshot.levelPressure,
    breakoutStrength: snapshot.breakoutStrength,
    volatilityCompression: snapshot.volatilityCompression,
    rangeExpansion: snapshot.rangeExpansion,
    volumeSpike: snapshot.volumeSpike,
    candleBodyStrength: snapshot.candleBodyStrength,
    sharpMoveProbability: snapshot.sharpMoveProbability,
    directionConfidence: snapshot.directionConfidence,
    outcome: snapshot.outcome,
    pnl: snapshot.pnl ?? null,
  }));
};

const evaluateGateWithLearning = async (candles: Awaited<ReturnType<typeof getCandlesForAnalysis>>, selectedRules?: RuleName[]) => {
  const baseGate = evaluateGate(candles, { selectedRules });
  const learningSnapshots = await loadLearningSnapshots();
  return applyOutcomeLearning(baseGate, learningSnapshots);
};

const getJwtSecret = () => process.env.JWT_SECRET?.trim() ?? '';

const getDashboardCredentials = () => ({
  username: process.env.DASHBOARD_USERNAME?.trim() ?? '',
  password: process.env.DASHBOARD_PASSWORD ?? '',
  passwordHash: process.env.DASHBOARD_PASSWORD_HASH?.trim() ?? '',
});

const isDashboardAuthConfigured = () => {
  const { username, password, passwordHash } = getDashboardCredentials();
  return Boolean(getJwtSecret() && username && (password || passwordHash));
};

const getDashboardAuthConfigError = () => {
  if (!getJwtSecret()) {
    return 'JWT_SECRET is missing.';
  }

  const { username, password, passwordHash } = getDashboardCredentials();
  if (!username || (!password && !passwordHash)) {
    return 'DASHBOARD_USERNAME and DASHBOARD_PASSWORD or DASHBOARD_PASSWORD_HASH must be set.';
  }

  return null;
};

const safeEqual = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
};

const validateDashboardPassword = async (candidatePassword: string) => {
  const { password, passwordHash } = getDashboardCredentials();

  if (passwordHash) {
    return bcrypt.compare(candidatePassword, passwordHash);
  }

  return safeEqual(candidatePassword, password);
};

const authenticateDashboardUser = async (payload: LoginPayload): Promise<AuthenticatedUser | null> => {
  const username = payload.username?.trim() ?? '';
  const password = payload.password ?? '';
  const configuredCredentials = getDashboardCredentials();

  if (!username || !password) {
    return null;
  }

  if (!safeEqual(username, configuredCredentials.username)) {
    return null;
  }

  const passwordMatches = await validateDashboardPassword(password);
  if (!passwordMatches) {
    return null;
  }

  return { username: configuredCredentials.username };
};

const createDashboardToken = (user: AuthenticatedUser) =>
  jwt.sign({ sub: user.username }, getJwtSecret(), { expiresIn: AUTH_TOKEN_TTL });

const verifyDashboardToken = (token: string): AuthenticatedUser => {
  const decoded = jwt.verify(token, getJwtSecret());

  if (typeof decoded === 'string' || typeof (decoded as DashboardJwtPayload).sub !== 'string') {
    throw new Error('Invalid token payload');
  }

  return { username: (decoded as DashboardJwtPayload).sub };
};

const extractBearerToken = (authorizationHeader?: string | string[]) => {
  if (!authorizationHeader) {
    return null;
  }

  if (Array.isArray(authorizationHeader)) {
    return extractBearerToken(authorizationHeader[0]);
  }

  const [scheme, token] = authorizationHeader.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }

  return token;
};

const unauthorizedResponse = (message: string, h: Hapi.ResponseToolkit) =>
  h.response({ success: false, message }).code(401).takeover();

const hapiServer = Hapi.server({
  port: process.env.PORT ?? 3001,
  host: process.env.HOST ?? '0.0.0.0',
  routes: {
    cors: {
      origin: ['*'],
      additionalHeaders: ['authorization'],
    }
  }
});

hapiServer.ext('onPreHandler', (request, h) => {
  if (request.method === 'options') {
    return h.continue;
  }

  if (!request.path.startsWith('/api/') || request.path === AUTH_LOGIN_PATH) {
    return h.continue;
  }

  const configError = getDashboardAuthConfigError();
  if (configError) {
    return h.response({
      success: false,
      message: `Dashboard auth is not configured. ${configError}`,
    }).code(503).takeover();
  }

  let token = extractBearerToken(request.headers.authorization);
  if (!token && request.path === '/api/stream/prices') {
    const queryToken = (request.query as { token?: unknown }).token;
    if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
      token = queryToken.trim();
    }
  }
  if (!token) {
    return unauthorizedResponse('Login required.', h);
  }

  try {
    verifyDashboardToken(token);
    return h.continue;
  } catch (error) {
    return unauthorizedResponse('Your session is invalid or has expired. Please log in again.', h);
  }
});

hapiServer.route({
  method: 'POST',
  path: AUTH_LOGIN_PATH,
  handler: async (request, h) => {
    const configError = getDashboardAuthConfigError();
    if (configError) {
      return h.response({
        success: false,
        message: `Dashboard auth is not configured. ${configError}`,
      }).code(503);
    }

    const user = await authenticateDashboardUser(request.payload as LoginPayload);
    if (!user) {
      return h.response({
        success: false,
        message: 'Invalid username or password.',
      }).code(401);
    }

    return {
      success: true,
      token: createDashboardToken(user),
      expiresIn: AUTH_TOKEN_TTL,
      user,
    };
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/auth/session',
  handler: (request) => {
    const token = extractBearerToken(request.headers.authorization);
    const user = verifyDashboardToken(token!);

    return {
      authenticated: true,
      user,
    };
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
  path: '/api/stream/prices',
  handler: (request, h) => {
    const stream = new PassThrough();
    let isClosed = false;

    const sendEvent = (eventName: string, payload: unknown) => {
      if (isClosed) {
        return;
      }
      stream.write(`event: ${eventName}\n`);
      stream.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const closeStream = () => {
      if (isClosed) {
        return;
      }
      isClosed = true;
      clearInterval(intervalId);
      stream.end();
    };

    const publishPrice = async () => {
      try {
        const price = await angelService.getQuote();
        sendEvent('price', {
          price,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        sendEvent('error', {
          message: 'Live price unavailable',
        });
      }
    };

    void publishPrice();
    const intervalId = setInterval(() => {
      void publishPrice();
    }, 2000);

    request.raw.req.on('close', closeStream);
    request.raw.req.on('aborted', closeStream);

    return h
      .response(stream)
      .type('text/event-stream')
      .header('Cache-Control', 'no-cache, no-transform')
      .header('Connection', 'keep-alive')
      .header('X-Accel-Buffering', 'no');
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/gate',
  handler: async (request) => {
    try {
      const selectedRules = parseSelectedRules((request.query as { rules?: string }).rules);
      const candles = await getCandlesForAnalysis() // 👈 shared
      if (!candles || candles.length === 0) {
        return { success: false, status: 'LOCKED', message: 'No candle data available' };
      }
      const gate = await evaluateGateWithLearning(candles, selectedRules);
      try {
        const livePrice = await angelService.getQuote();
        return {
          ...gate,
          currentPrice: livePrice,
        };
      } catch (quoteError) {
        console.warn('⚠️ Failed to fetch live quote for /api/gate. Falling back to candle close.', quoteError);
        return gate;
      }
    } catch (error) {
      console.error('❌ Error in /api/gate:', error);
      return { success: false, status: 'LOCKED', message: `Analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/expiries',
  handler: async () => {
    try {
      const scrips = await orderService.getScripMaster()
      const niftyOptions = scrips.filter((s: any) =>
        s.name === 'NIFTY' && s.instrumenttype === 'OPTIDX'
      )

      if (niftyOptions.length === 0) {
        return { success: false, message: 'No NIFTY options found' }
      }

      // Get unique expiries and sort by date
      const today = new Date()
      const expiries = [...new Set(niftyOptions.map((s: any) => s.expiry))]
        .map(exp => ({
          raw: exp,
          date: new Date(exp.slice(0, 2) + ' ' + exp.slice(2, 5) + ' ' + exp.slice(5)),
          formatted: new Date(exp.slice(0, 2) + ' ' + exp.slice(2, 5) + ' ' + exp.slice(5)).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          })
        }))
        .filter(e => e.date >= today)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 4) // Return next 4 expiries

      return { success: true, expiries }
    } catch (error) {
      console.error('Error fetching expiries:', error)
      return { success: false, message: 'Failed to fetch expiries' }
    }
  }
})

hapiServer.route({
  method: 'GET',
  path: '/api/option-chain',
  handler: async (request) => {
    try {
      const expiry = (request.query as { expiry?: string }).expiry
      if (!expiry) {
        return { success: false, message: 'Expiry parameter is required' }
      }

      const scrips = await orderService.getScripMaster()
      const niftyOptions = scrips.filter((s: any) =>
        s.name === 'NIFTY' && s.instrumenttype === 'OPTIDX' && s.expiry === expiry
      )

      if (niftyOptions.length === 0) {
        return { success: false, message: `No options found for expiry ${expiry}` }
      }

      // Group by strike price
      const strikeMap = new Map<number, { call?: any; put?: any }>()

      niftyOptions.forEach((option: any) => {
        const strikePrice = parseFloat(option.strike) / 100
        const isCall = option.symbol.endsWith('CE')

        if (!strikeMap.has(strikePrice)) {
          strikeMap.set(strikePrice, {})
        }

        const strikeData = strikeMap.get(strikePrice)!
        if (isCall) {
          strikeData.call = {
            symbol: option.symbol,
            token: option.token,
            strike: strikePrice,
            expiry: option.expiry,
            lotSize: parseInt(option.lotsize),
            // Add more fields as needed
          }
        } else {
          strikeData.put = {
            symbol: option.symbol,
            token: option.token,
            strike: strikePrice,
            expiry: option.expiry,
            lotSize: parseInt(option.lotsize),
            // Add more fields as needed
          }
        }
      })

      // Convert to array and sort by strike price
      const optionChain = Array.from(strikeMap.entries())
        .map(([strike, options]) => ({
          strike,
          call: options.call,
          put: options.put,
        }))
        .sort((a, b) => a.strike - b.strike)

      return {
        success: true,
        expiry,
        expiryFormatted: new Date(expiry.slice(0, 2) + ' ' + expiry.slice(2, 5) + ' ' + expiry.slice(5)).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        }),
        optionChain
      }
    } catch (error) {
      console.error('Error fetching option chain:', error)
      return { success: false, message: 'Failed to fetch option chain' }
    }
  }
})

hapiServer.route({
  method: 'POST',
  path: '/api/trade',
  handler: async (request) => {
    const { direction, currentPrice, stopLoss, target, isPaper, selectedRules, expiry, selectedOption, orderMode, limitPrice } = request.payload as {
      direction: Direction
      currentPrice: number
      stopLoss: number
      target: number
      isPaper: boolean
      selectedRules?: RuleName[]
      expiry?: string
      orderMode?: 'MARKET' | 'LIMIT'
      limitPrice?: number
      selectedOption?: {
        token: string
        symbol: string
        lotSize: number
        type: 'CE' | 'PE'
        strike: number
        expiry: string
      }
    }

    // Market-hours check only for real-money trades, using IST (09:15-15:30).
    if (!isPaper) {
      const totalMinutes = getIstMinutes();
      if (totalMinutes < 555 || totalMinutes > 930) {
        return { success: false, message: '⛔ Market is closed for live trading (IST 09:15-15:30).' }
      }
    }

    const candles = await getCandlesForAnalysis();
    const gate = await evaluateGateWithLearning(candles, selectedRules);

    if (gate.status !== 'OPEN' || gate.direction !== direction) {
      return {
        success: false,
        message: gate.direction
          ? `Setup changed. Gate is now ${gate.status} for ${gate.direction}.`
          : `Setup changed. Gate is now ${gate.status}.`,
        gate,
      };
    }

    if (!selectedOption) {
      return {
        success: false,
        message: 'Please select a contract from option chain. Auto OTM selection is disabled.',
      };
    }

    if (direction === 'LONG' && selectedOption.type !== 'CE') {
      return {
        success: false,
        message: 'For LONG direction, please select a CE contract.',
      };
    }

    if (direction === 'SHORT' && selectedOption.type !== 'PE') {
      return {
        success: false,
        message: 'For SHORT direction, please select a PE contract.',
      };
    }
    if (orderMode === 'LIMIT' && (!limitPrice || limitPrice <= 0)) {
      return {
        success: false,
        message: 'Please provide a valid limit price.',
      };
    }

    const strike = {
      token: selectedOption.token,
      symbol: selectedOption.symbol,
      lotsize: selectedOption.lotSize,
    };
    console.log(`Using user-selected contract: ${strike.symbol} (${strike.token})`);
    const liveOptionPrice = await angelService.getQuoteForSymbol(strike.token)
    const entryPrice = orderMode === 'LIMIT' ? limitPrice! : liveOptionPrice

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
      niftyEntryPrice: selectedOption?.strike ?? currentPrice,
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
          orderMode,
          limitPrice,
        })
      } catch (error: any) {
        console.error('❌ Real trade execution failed:', error)
        return { success: false, message: `Execution failed: ${error.message || 'API Error'}` }
      }
    }
    
    await TradeModel.create(trade);
    try {
      await TradeLearningModel.create(createTradeLearningSnapshot(gate, trade.id, direction));
    } catch (error) {
      console.warn('⚠️ Failed to persist learning snapshot for trade', trade.id, error);
    }

    return { 
      success: true, 
      isPaper,
      trade,
      strike,
      selectedOptionUsed: true,
      orderMode: orderMode ?? 'MARKET',
      limitPrice: orderMode === 'LIMIT' ? limitPrice : null,
      gate,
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

// Update trade stop loss (for trailing stop)
hapiServer.route({
  method: 'PUT',
  path: '/api/trades/{id}/stoploss',
  handler: async (request) => {
    const { id } = request.params
    const { stopLoss } = request.payload as { stopLoss: number }

    if (!stopLoss || typeof stopLoss !== 'number') {
      return { success: false, message: 'Invalid stopLoss value' }
    }

    const trade = await TradeModel.findByPk(id)
    if (!trade) return { success: false, message: 'Trade not found' }

    // Only update if new stop loss is better (higher for LONG, lower for SHORT)
    if (
      (trade.direction === 'LONG' && stopLoss > trade.stopLoss) ||
      (trade.direction === 'SHORT' && stopLoss < trade.stopLoss)
    ) {
      trade.stopLoss = stopLoss
      await trade.save()
      return { success: true, trade: toTrade(trade) }
    }

    return { success: true, message: 'Stop loss not updated (not better than current)', trade: toTrade(trade) }
  }
})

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
    const learningSnapshot = await TradeLearningModel.findByPk(id);
    if (learningSnapshot) {
      learningSnapshot.pnl = trade.pnl;
      learningSnapshot.outcome = classifyOutcome(trade.pnl);
      await learningSnapshot.save();
    }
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
  path: '/api/watchlist',
  handler: async (request) => {
    try {
      const index = request.query.index as string | undefined;
      const page = parseInt((request.query.page as string) || '1', 10);
      const limit = parseInt((request.query.limit as string) || '50', 10);

      // Generate expanded mock data with Nifty50, Nifty250, Nifty500, Midcaps, Smallcaps
      const generateStocks = () => {
        const stocks: any[] = [];
        
        // Nifty50 actual stocks
        const nifty50Stocks = [
          { symbol: 'RELIANCE', name: 'Reliance Industries', price: 2450, marketCap: 'LARGE_CAP' },
          { symbol: 'TCS', name: 'Tata Consultancy Services', price: 3890, marketCap: 'LARGE_CAP' },
          { symbol: 'HDFCBANK', name: 'HDFC Bank', price: 1650, marketCap: 'LARGE_CAP' },
          { symbol: 'INFY', name: 'Infosys', price: 1425, marketCap: 'LARGE_CAP' },
          { symbol: 'ICICIBANK', name: 'ICICI Bank', price: 1080, marketCap: 'LARGE_CAP' },
          { symbol: 'SBIN', name: 'State Bank of India', price: 780, marketCap: 'LARGE_CAP' },
          { symbol: 'BHARTIARTL', name: 'Bharti Airtel', price: 1350, marketCap: 'LARGE_CAP' },
          { symbol: 'ITC', name: 'ITC Limited', price: 450, marketCap: 'LARGE_CAP' },
          { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', price: 1780, marketCap: 'LARGE_CAP' },
          { symbol: 'LT', name: 'Larsen & Toubro', price: 3450, marketCap: 'LARGE_CAP' },
          { symbol: 'AXISBANK', name: 'Axis Bank', price: 1120, marketCap: 'LARGE_CAP' },
          { symbol: 'HCLTECH', name: 'HCL Technologies', price: 1280, marketCap: 'LARGE_CAP' },
          { symbol: 'ASIANPAINT', name: 'Asian Paints', price: 2980, marketCap: 'LARGE_CAP' },
          { symbol: 'MARUTI', name: 'Maruti Suzuki', price: 12500, marketCap: 'LARGE_CAP' },
          { symbol: 'NTPC', name: 'NTPC Limited', price: 340, marketCap: 'LARGE_CAP' },
          { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical', price: 1680, marketCap: 'LARGE_CAP' },
          { symbol: 'TITAN', name: 'Titan Company', price: 3450, marketCap: 'LARGE_CAP' },
          { symbol: 'BAJFINANCE', name: 'Bajaj Finance', price: 7200, marketCap: 'LARGE_CAP' },
          { symbol: 'WIPRO', name: 'Wipro Limited', price: 460, marketCap: 'LARGE_CAP' },
          { symbol: 'ULTRACEMCO', name: 'UltraTech Cement', price: 10250, marketCap: 'LARGE_CAP' },
          { symbol: 'M&M', name: 'Mahindra & Mahindra', price: 2450, marketCap: 'LARGE_CAP' },
          { symbol: 'ADANIPORTS', name: 'Adani Ports', price: 820, marketCap: 'LARGE_CAP' },
          { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv', price: 1650, marketCap: 'LARGE_CAP' },
          { symbol: 'DIVISLAB', name: 'Divis Laboratories', price: 3890, marketCap: 'LARGE_CAP' },
          { symbol: 'CIPLA', name: 'Cipla', price: 1450, marketCap: 'LARGE_CAP' },
          { symbol: 'DRREDDY', name: 'Dr Reddy Labs', price: 6780, marketCap: 'LARGE_CAP' },
          { symbol: 'GRASIM', name: 'Grasim Industries', price: 1890, marketCap: 'LARGE_CAP' },
          { symbol: 'TATAMOTORS', name: 'Tata Motors', price: 920, marketCap: 'LARGE_CAP' },
          { symbol: 'ONGC', name: 'Oil and Natural Gas Corp', price: 180, marketCap: 'LARGE_CAP' },
          { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals', price: 6780, marketCap: 'LARGE_CAP' },
          { symbol: 'PIDILITIND', name: 'Pidilite Industries', price: 2850, marketCap: 'LARGE_CAP' },
          { symbol: 'POWERGRID', name: 'Power Grid Corporation', price: 280, marketCap: 'LARGE_CAP' },
          { symbol: 'TATASTEEL', name: 'Tata Steel', price: 145, marketCap: 'MID_CAP' },
          { symbol: 'HINDALCO', name: 'Hindalco Industries', price: 580, marketCap: 'MID_CAP' },
          { symbol: 'JSWSTEEL', name: 'JSW Steel', price: 920, marketCap: 'MID_CAP' },
          { symbol: 'GAIL', name: 'GAIL India', price: 220, marketCap: 'MID_CAP' },
          { symbol: 'BERGEPAINT', name: 'Berger Paints', price: 580, marketCap: 'MID_CAP' },
          { symbol: 'DABUR', name: 'Dabur India', price: 580, marketCap: 'MID_CAP' },
          { symbol: 'EICHERMOT', name: 'Eicher Motors', price: 4120, marketCap: 'MID_CAP' },
          { symbol: 'GODREJPROP', name: 'Godrej Properties', price: 2450, marketCap: 'MID_CAP' },
          { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank', price: 85, marketCap: 'MID_CAP' },
          { symbol: 'LUPIN', name: 'Lupin', price: 1250, marketCap: 'MID_CAP' },
          { symbol: 'SHREECEM', name: 'Shree Cement', price: 24500, marketCap: 'MID_CAP' },
          { symbol: 'TRENT', name: 'Trent', price: 5800, marketCap: 'MID_CAP' },
          { symbol: 'VOLTAS', name: 'Voltas', price: 980, marketCap: 'MID_CAP' },
          { symbol: 'ZEEL', name: 'Zee Entertainment', price: 180, marketCap: 'MID_CAP' },
          { symbol: 'JUBLFOOD', name: 'Jubilant FoodWorks', price: 580, marketCap: 'SMALL_CAP' },
          { symbol: 'MUTHOOTFIN', name: 'Muthoot Finance', price: 1250, marketCap: 'SMALL_CAP' },
          { symbol: 'NAUKRI', name: 'Naukri', price: 5800, marketCap: 'SMALL_CAP' },
          { symbol: 'PEL', name: 'Pel', price: 380, marketCap: 'SMALL_CAP' },
          { symbol: 'RELAXO', name: 'Relaxo Footwears', price: 890, marketCap: 'SMALL_CAP' },
        ];

        // Nifty50 stocks
        nifty50Stocks.forEach((stock, i) => {
          const change = (Math.random() - 0.4) * 100;
          const changePercent = (change / stock.price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          
          stocks.push({
            symbol: stock.symbol,
            name: stock.name,
            price: stock.price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 50000000),
            index: 'NIFTY50',
            marketCap: stock.marketCap,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: stock.price * (1 + Math.random() * 0.1),
          });
        });

        // Additional Nifty100 stocks (51-100)
        const nifty100Additional = [
          'TATASTEEL', 'HINDALCO', 'JSWSTEEL', 'GAIL', 'BERGEPAINT', 'DABUR', 'EICHERMOT', 'GODREJPROP', 'IDFCFIRSTB', 'LUPIN',
          'SHREECEM', 'TRENT', 'VOLTAS', 'ZEEL', 'JUBLFOOD', 'MUTHOOTFIN', 'NAUKRI', 'PEL', 'RELAXO', 'COALINDIA', 'BPCL',
          'OBEROIRLTY', 'BRITANNIA', 'HINDUNILVR', 'UPL', 'NESTLEIND', 'MCDOWELL-N', 'DMART', 'SBILIFE', 'HEROMOTOCO',
          'DIVISLAB', 'CIPLA', 'DRREDDY', 'GRASIM', 'TATAMOTORS', 'ONGC', 'APOLLOHOSP', 'PIDILITIND', 'POWERGRID', 'BAJAJ-AUTO',
        ];
        
        nifty100Additional.forEach((symbol, i) => {
          const price = 300 + Math.random() * 5000;
          const change = (Math.random() - 0.4) * 80;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          
          stocks.push({
            symbol,
            name: `${symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 30000000),
            index: 'NIFTY100',
            marketCap: i < 15 ? 'LARGE_CAP' : 'MID_CAP',
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        // Nifty250 stocks (101-250)
        const nifty250Stocks = [
          'ADANIENT', 'ADANIPORTS', 'ADANITRANS', 'ADANIGREEN', 'ADANIGAS', 'ADANIPORTS', 'ADANIPOWER', 'AMBUJACEM',
          'AUROPHARMA', 'AUBANK', 'BANKBARODA', 'BHEL', 'BIOCON', 'BOSCHLTD', 'CANBK', 'CHOLAHLDNG', 'CIPLA',
          'COALINDIA', 'COLPAL', 'CONCOR', 'CUMMINSIND', 'DIXON', 'DLF', 'DMART', 'EICHERMOT', 'EXIDEIND', 'FEDERALBNK',
          'GAIL', 'GLENMARK', 'GMRINFRA', 'GODREJCP', 'GODREJPROP', 'GRANULES', 'GUJGASLTD', 'HAVELLS', 'HCLTECH',
          'HDFCAMC', 'HDFCLIFE', 'HEROMOTOCO', 'HINDALCO', 'HINDPETRO', 'HINDUSTANUNILEVER', 'HINDZINC', 'IBULHSGFIN',
          'ICICIGI', 'ICICIPRULI', 'IDFC', 'IDFCFIRSTB', 'IGL', 'INDIGO', 'INDUSINDBK', 'INFRATEL', 'INFY', 'IOC',
          'IPCALAB', 'ITC', 'JINDALSTEL', 'JINDALSAW', 'JKCEMENT', 'JUBLFOOD', 'JUBLPHARMA', 'KOTAKBANK', 'LALPATHLAB',
          'LICHSGFIN', 'LT', 'LTI', 'LTIM', 'LUPIN', 'M&M', 'M&MFIN', 'MANAPPURAM', 'MARICO', 'MARUTI',
          'MCDOWELL-N', 'METROPOLIS', 'MFSL', 'MGL', 'MINDTREE', 'MOTHERSON', 'MRF', 'MUTHOOTFIN', 'NAUKRI',
          'NAVINFLUOR', 'NESTLEIND', 'NMDC', 'NTPC', 'OBEROIRLTY', 'OFSS', 'ONGC', 'PAGEIND', 'PEL', 'PETRONET',
          'PFC', 'PGHL', 'PIDILITIND', 'PNB', 'POWERGRID', 'PVRINOX', 'RAMCOCEM', 'RBLBANK', 'RECLTD', 'RELIANCE',
          'SAIL', 'SBICARD', 'SBILIFE', 'SBIN', 'SHREECEM', 'SHRIRAMFIN', 'SIEMENS', 'SRF', 'SRTRANSFIN', 'SUNPHARMA',
          'SUNTV', 'SUPRAJIT', 'SUZLON', 'SYNGENE', 'TATACHEM', 'TATACONSUM', 'TATAMOTORS', 'TATAPOWER', 'TATASTEEL',
          'TCS', 'TECHM', 'TITAN', 'TORNTPHARM', 'TORNTPOWER', 'TRENT', 'TTKPRESTIG', 'TVSMOTOR', 'UBL', 'ULTRACEMCO',
        ];
        
        nifty250Stocks.forEach((symbol, i) => {
          const price = 100 + Math.random() * 3000;
          const change = (Math.random() - 0.4) * 60;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          const marketCap = i < 150 ? 'LARGE_CAP' : 'MID_CAP';
          
          stocks.push({
            symbol,
            name: `${symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 20000000),
            index: 'NIFTY250',
            marketCap,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        // Nifty500 additional stocks (251-500)
        const nifty500Additional = [
          '3MINDIA', 'AARTIDRUGS', 'AARTIIND', 'AAVAS', 'ABB', 'ABCAPITAL', 'ABFRL', 'ACC', 'ADANIGAS', 'ADANIGREEN',
          'ADANIPORTS', 'ADANIPOWER', 'ADANITRANS', 'AEGISCHEM', 'AIAENG', 'AJANTPHARM', 'AKSHARCHF', 'ALOKINDS', 'AMARAJABAT', 'AMBER',
          'AMBUJACEM', 'APARINDS', 'APLLTD', 'APOLLOHOSP', 'APOLLOTYRE', 'ARVIND', 'ASAHIINDIA', 'ASIANPAINT', 'ASTERDM', 'ASTRAL',
          'ATUL', 'AUROPHARMA', 'AVANTIFEED', 'AXISBANK', 'BAJAJ-AUTO', 'BAJAJFINSV', 'BAJFINANCE', 'BALKRISIND', 'BALRAMCHIN', 'BANDHANBNK',
          'BANKBARODA', 'BATAINDIA', 'BAYERCROP', 'BBTC', 'BCG', 'BEL', 'BEML', 'BERGEPAINT', 'BHEL', 'BHARATFORG',
          'BHARATRAS', 'BHEL', 'BIOCON', 'BIRLACORPN', 'BLS', 'BOSCHLTD', 'BPCL', 'BRITANNIA', 'BSE', 'CASTROLIND',
          'CCL', 'CEATLTD', 'CENTRALBK', 'CENTURYTEX', 'CERA', 'CHAMBLFERT', 'CHOLAHLDNG', 'CIPLA', 'COALINDIA', 'COCHINSHIP',
          'COLPAL', 'CONCOR', 'COROMANDEL', 'CROMPTON', 'CUB', 'CUMMINSIND', 'DABUR', 'DALBHARAT', 'DALMIABHAJ', 'DCMSHRIRAM',
          'DEEPAKNTR', 'DELTACORP', 'DIXON', 'DLF', 'DMART', 'DODGE', 'DPABHAVESHI', 'DRREDDY', 'DURABLEORG', 'EICHERMOT',
          'EIDPARRY', 'EIHOTEL', 'EMAMI', 'ENDURANCE', 'ENGINERSIN', 'EPL', 'EQUITAS', 'EQUITASBNK', 'ERIS', 'ESCORTS',
          'EVERESTIND', 'EXIDEIND', 'FDC', 'FEDERALBNK', 'FIEMIND', 'FINPIPE', 'FORTIS', 'FSL', 'GAIL', 'GALAXYSURF',
          'GESHIP', 'GICRE', 'GLENMARK', 'GMRINFRA', 'GODFRIGPH', 'GODREJAGRO', 'GODREJCP', 'GODREJIND', 'GODREJPROP', 'GRANULES',
          'GRAPHITE', 'GREAVESCOT', 'GRINDWELL', 'GSKCONS', 'GSFC', 'GUJGASLTD', 'GUJALKALI', 'HCLTECH', 'HDFC', 'HDFCAMC',
          'HDFCBANK', 'HDFCLIFE', 'HEROMOTOCO', 'HINDALCO', 'HINDCOPPER', 'HINDPETRO', 'HINDUNILVR', 'HINDZINC', 'HINDZINC', 'HIKAL',
          'HINDZINC', 'HINDZINC', 'HINDZINC', 'IBREALEST', 'IBULHSGFIN', 'ICICIBANK', 'ICICIGI', 'ICICIPRULI', 'IDEA', 'IDFC',
          'IDFCFIRSTB', 'IEX', 'IFCI', 'IFIND', 'IGL', 'IIFL', 'IIFLWAM', 'IIFLSEC', 'INDIAMART', 'INDIANB',
          'INDIGO', 'INDUSINDBK', 'INDUSTOWER', 'INTELLECT', 'INFY', 'INGERRAND', 'INOXLEISUR', 'IOCL', 'IOC', 'IPCALAB',
          'IRB', 'IRCON', 'ITC', 'ITDC', 'JBCHEPHARM', 'JINDALSAW', 'JINDALSTEL', 'JKCEMENT', 'JINDALSTEL', 'JKLAKSHMI',
          'JKPAPER', 'JSL', 'JSWENERGY', 'JSWHL', 'JSWSTEEL', 'JUBILANT', 'JUBLFOOD', 'JUBLPHARMA', 'JYOTHYLAB', 'KALYANKJIL',
          'KARURVYSYA', 'KEC', 'KIIT', 'KOTAKBANK', 'KPITTECH', 'KPRMILL', 'KSCL', 'KSB', 'L&TFH', 'LALPATHLAB',
          'LAXMIMACH', 'LICHSGFIN', 'LT', 'LTIM', 'LTI', 'LUPIN', 'M&M', 'M&MFIN', 'MADHAVBAJ', 'MADHUCON',
          'MAHINDCIE', 'MAHSEAMLES', 'MAHLIFE', 'MASTEK', 'MASTEK', 'MASTEK', 'MCX', 'MEGH', 'METROPOLIS',
          'MFSL', 'MGL', 'MHRIL', 'MINDACORP', 'MINDTREE', 'MOTHERSON', 'MPHASIS', 'MRF', 'MUTHOOTFIN', 'NAM-INDIA',
          'NATIONALUM', 'NAUKRI', 'NAVINFLUOR', 'NCC', 'NESTLEIND', 'NETWORK18', 'NHPC', 'NIACL', 'NLCINDIA', 'NMDC',
          'NTPC', 'NUVOCO', 'OBEROIRLTY', 'OFSS', 'ONGC', 'ORIENTELEC', 'PAGEIND', 'PANACEABIO', 'PVRINOX', 'PEL',
          'PETRONET', 'PFC', 'PGHH', 'PHOENIXLTD', 'PIDILITIND', 'PNB', 'POLYPLEX', 'PNCINFRA', 'POWERGRID', 'PRABHATIND',
          'PRSMJOHNSN', 'PTC', 'PVR', 'QUINTESS', 'RALLIS', 'RAMCOCEM', 'RBLBANK', 'RCF', 'RECLTD', 'RELIANCE',
          'RENUKA', 'REVATHI', 'RITES', 'RNAM', 'ROCKASIAC', 'ROLTA', 'RSYSTEMS', 'RUCHI', 'SAIL', 'SAKTHISOFT',
          'SAREGAMA', 'SASTASUNDR', 'SBICARD', 'SBILIFE', 'SBIN', 'SCHAEFFLER', 'SCHNEIDER', 'SEQUENT', 'SHARDACROP', 'SHOPERSTOP',
          'SHREECEM', 'SHRIRAM', 'SHRIRAMFIN', 'SIEMENS', 'SIS', 'SOLARINDS', 'SONATSOFTW', 'SOUTHWEST', 'SPARC', 'SREERAM',
          'SRF', 'SRTRANSFIN', 'STAR', 'STLTECH', 'SUNPHARMA', 'SUNTV', 'SUPRAJIT', 'SUZLON', 'SWANENERGY', 'SYNGENE',
          'TANLA', 'TATACHEM', 'TATACONSUM', 'TATAMOTORS', 'TATAMTRDVR', 'TATAPOWER', 'TATASTEEL', 'TCS', 'TECHM', 'TEJASNET',
          'TIMKEN', 'TITAN', 'TORNTPHARM', 'TORNTPOWER', 'TRENT', 'TRIDENT', 'TRITURBINE', 'TTKPRESTIG', 'TV18BRDCST', 'TVSMOTOR',
          'UBL', 'UCOBANK', 'UJJIVAN', 'ULTRACEMCO', 'UNIONBANK', 'UPL', 'VADILALIND', 'VARROC', 'VENKEYS', 'VESUVIUS',
          'VOLTAS', 'WELCORP', 'WELSPUN', 'WESTLIFE', 'WIPRO', 'WOCKPHARMA', 'WSTCSTPAPR', 'YESBANK', 'ZFCVINDIA', 'ZEEL',
          'ZYDUSLIFE', 'ZYDUSWELL',
        ];
        
        nifty500Additional.forEach((symbol, i) => {
          const price = 50 + Math.random() * 1500;
          const change = (Math.random() - 0.4) * 40;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          const marketCap = i < 150 ? 'MID_CAP' : 'SMALL_CAP';
          
          stocks.push({
            symbol,
            name: `${symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 15000000),
            index: 'NIFTY500',
            marketCap,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        return stocks;
      };

      const allStocks = generateStocks();

      // Filter by index
      let filteredStocks = index && index !== 'ALL' 
        ? allStocks.filter(stock => stock.index === index)
        : allStocks;

      // Get total count before pagination
      const totalCount = filteredStocks.length;

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const paginatedStocks = filteredStocks.slice(startIndex, startIndex + limit);

      // Get top performers by market cap
      const topPerformers = {
        LARGE_CAP: allStocks.filter(s => s.marketCap === 'LARGE_CAP').sort((a, b) => b.changePercent - a.changePercent).slice(0, 5),
        MID_CAP: allStocks.filter(s => s.marketCap === 'MID_CAP').sort((a, b) => b.changePercent - a.changePercent).slice(0, 5),
        SMALL_CAP: allStocks.filter(s => s.marketCap === 'SMALL_CAP').sort((a, b) => b.changePercent - a.changePercent).slice(0, 5),
      };

      // Get stocks near all-time high
      const athStocks = allStocks.filter(s => s.nearATH).slice(0, 10);

      // Mock pattern detection - in production, this would use actual technical analysis
      const patterns = [
        { symbol: 'POWERGRID', name: 'Power Grid Corporation', pattern: 'DOUBLE_BOTTOM', strength: 'STRONG', currentPrice: 280.60 },
        { symbol: 'TATAMOTORS', name: 'Tata Motors', pattern: 'TRIPLE_BOTTOM', strength: 'MODERATE', currentPrice: 920.45 },
        { symbol: 'JSWSTEEL', name: 'JSW Steel', pattern: 'DOUBLE_BOTTOM', strength: 'STRONG', currentPrice: 920.80 },
        { symbol: 'HINDALCO', name: 'Hindalco Industries', pattern: 'TRIPLE_BOTTOM', strength: 'WEAK', currentPrice: 580.25 },
        { symbol: 'GAIL', name: 'GAIL India', pattern: 'DOUBLE_BOTTOM', strength: 'MODERATE', currentPrice: 220.15 },
        { symbol: 'BERGEPAINT', name: 'Berger Paints', pattern: 'DOUBLE_BOTTOM', strength: 'STRONG', currentPrice: 580.30 },
        { symbol: 'TRENT', name: 'Trent', pattern: 'TRIPLE_BOTTOM', strength: 'STRONG', currentPrice: 5800.45 },
        { symbol: 'VOLTAS', name: 'Voltas', pattern: 'DOUBLE_BOTTOM', strength: 'MODERATE', currentPrice: 980.30 },
      ];

      return {
        stocks: paginatedStocks,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
        topPerformers,
        patterns,
        athStocks,
      };
    } catch (error) {
      console.error('❌ Error in /api/watchlist:', error);
      return { success: false, message: `Watchlist fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`, error: 'FETCH_FAILED' };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/stock/{symbol}',
  handler: async (request) => {
    try {
      const symbol = request.params.symbol as string;

      // Generate weekly chart data (last 52 weeks)
      const basePrice = 1000 + Math.random() * 500;
      const weeklyData = [];
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 52 * 7); // 52 weeks back
      
      let currentPrice = basePrice;
      for (let i = 0; i < 52; i++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + (i * 7));
        
        const open = currentPrice;
        const change = (Math.random() - 0.45) * 50;
        currentPrice += change;
        const high = Math.max(open, currentPrice) + Math.random() * 20;
        const low = Math.min(open, currentPrice) - Math.random() * 20;
        const close = currentPrice;
        
        weeklyData.push({
          time: Math.floor(date.getTime() / 1000),
          open,
          high,
          low,
          close,
        });
      }

      // Mock stock data - in production, this should fetch from AngelOne API or database
      const stockData: any = {
        symbol,
        name: `${symbol} Limited`,
        price: weeklyData[weeklyData.length - 1].close,
        change: weeklyData[weeklyData.length - 1].close - weeklyData[weeklyData.length - 2].close,
        changePercent: ((weeklyData[weeklyData.length - 1].close - weeklyData[weeklyData.length - 2].close) / weeklyData[weeklyData.length - 2].close) * 100,
        marketCap: 'LARGE_CAP',
        index: 'NIFTY50',
        weeklyData,
        technical: {
          rsi: 50 + Math.random() * 30,
          macd: Math.random() * 20 - 10,
          ema20: 1000 + Math.random() * 500,
          support: 900 + Math.random() * 100,
          resistance: 1100 + Math.random() * 100,
          patterns: [
            { type: 'DOUBLE_BOTTOM', strength: 'Strong', description: 'Forming double bottom pattern with strong reversal signal' },
            { type: 'BULLISH_FLAG', strength: 'Moderate', description: 'Bullish flag pattern indicating continuation' },
          ],
        },
        fundamental: {
          marketCap: 5000000000000,
          pe: 20 + Math.random() * 10,
          pb: 2 + Math.random() * 2,
          dividendYield: 1 + Math.random() * 2,
          roe: 15 + Math.random() * 10,
          debtEquity: 0.2 + Math.random() * 0.5,
          eps: 50 + Math.random() * 50,
          description: `${symbol} is a leading company in its sector with strong market presence and consistent performance over the years. The company has demonstrated robust financial health and continues to deliver value to shareholders through strategic initiatives and operational excellence.`,
          sector: 'Technology',
          industry: 'Software Services',
        },
      };

      return { stock: stockData };
    } catch (error) {
      console.error('❌ Error in /api/stock:', error);
      return { success: false, message: `Stock fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`, error: 'FETCH_FAILED' };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/bigmoney',
  handler: async (request) => {
    try {
      // Big money flow data - sectors attracting institutional money
      const moneyFlow = [
        { sector: 'Technology', flow: 12500, change: 15.2, trend: 'bullish' },
        { sector: 'Banking', flow: 8900, change: 8.5, trend: 'bullish' },
        { sector: 'Healthcare', flow: 6200, change: 12.3, trend: 'bullish' },
        { sector: 'Consumer Goods', flow: 4500, change: 5.1, trend: 'neutral' },
        { sector: 'Energy', flow: 3200, change: -2.3, trend: 'bearish' },
        { sector: 'Infrastructure', flow: 2800, change: 3.8, trend: 'neutral' },
        { sector: 'Metals', flow: 1500, change: -8.5, trend: 'bearish' },
        { sector: 'Automobile', flow: 2100, change: 7.2, trend: 'bullish' },
      ];

      // Big investors and their portfolios
      const bigInvestors = [
        {
          name: 'Rakesh Jhunjhunwala',
          type: 'Individual Investor',
          portfolioValue: 45000,
          topHoldings: [
            { symbol: 'RELIANCE', name: 'Reliance Industries', value: 8500, weight: 18.9 },
            { symbol: 'TCS', name: 'Tata Consultancy Services', value: 7200, weight: 16.0 },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', value: 6500, weight: 14.4 },
            { symbol: 'INFY', name: 'Infosys', value: 5800, weight: 12.9 },
            { symbol: 'ICICIBANK', name: 'ICICI Bank', value: 5200, weight: 11.6 },
          ],
          recentBuys: [
            { symbol: 'RELIANCE', name: 'Reliance Industries', quantity: 50000, date: '2026-05-01' },
            { symbol: 'INFY', name: 'Infosys', quantity: 35000, date: '2026-04-28' },
            { symbol: 'TCS', name: 'Tata Consultancy Services', quantity: 20000, date: '2026-04-25' },
          ],
        },
        {
          name: 'Radhakishan Damani',
          type: 'Individual Investor',
          portfolioValue: 38000,
          topHoldings: [
            { symbol: 'DABUR', name: 'Dabur India', value: 6200, weight: 16.3 },
            { symbol: 'TRENT', name: 'Trent', value: 5800, weight: 15.3 },
            { symbol: 'VOLTAS', name: 'Voltas', value: 5200, weight: 13.7 },
            { symbol: 'TATAMOTORS', name: 'Tata Motors', value: 4800, weight: 12.6 },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', value: 4500, weight: 11.8 },
          ],
          recentBuys: [
            { symbol: 'TRENT', name: 'Trent', quantity: 40000, date: '2026-05-02' },
            { symbol: 'VOLTAS', name: 'Voltas', quantity: 25000, date: '2026-04-30' },
            { symbol: 'DABUR', name: 'Dabur India', quantity: 30000, date: '2026-04-27' },
          ],
        },
        {
          name: 'Shiv Kukreja',
          type: 'Individual Investor',
          portfolioValue: 25000,
          topHoldings: [
            { symbol: 'BAJFINANCE', name: 'Bajaj Finance', value: 4500, weight: 18.0 },
            { symbol: 'MARUTI', name: 'Maruti Suzuki', value: 4200, weight: 16.8 },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', value: 3800, weight: 15.2 },
            { symbol: 'RELIANCE', name: 'Reliance Industries', value: 3500, weight: 14.0 },
            { symbol: 'TCS', name: 'Tata Consultancy Services', value: 3000, weight: 12.0 },
          ],
          recentBuys: [
            { symbol: 'BAJFINANCE', name: 'Bajaj Finance', quantity: 15000, date: '2026-05-03' },
            { symbol: 'MARUTI', name: 'Maruti Suzuki', quantity: 10000, date: '2026-05-01' },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', quantity: 20000, date: '2026-04-29' },
          ],
        },
        {
          name: 'SBI Mutual Fund',
          type: 'Institutional Investor',
          portfolioValue: 850000,
          topHoldings: [
            { symbol: 'RELIANCE', name: 'Reliance Industries', value: 125000, weight: 14.7 },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', value: 110000, weight: 12.9 },
            { symbol: 'ICICIBANK', name: 'ICICI Bank', value: 98000, weight: 11.5 },
            { symbol: 'INFY', name: 'Infosys', value: 92000, weight: 10.8 },
            { symbol: 'TCS', name: 'Tata Consultancy Services', value: 85000, weight: 10.0 },
          ],
          recentBuys: [
            { symbol: 'RELIANCE', name: 'Reliance Industries', quantity: 500000, date: '2026-05-04' },
            { symbol: 'HDFCBANK', name: 'HDFC Bank', quantity: 450000, date: '2026-05-02' },
            { symbol: 'INFY', name: 'Infosys', quantity: 300000, date: '2026-05-01' },
          ],
        },
        {
          name: 'HDFC Mutual Fund',
          type: 'Institutional Investor',
          portfolioValue: 780000,
          topHoldings: [
            { symbol: 'HDFCBANK', name: 'HDFC Bank', value: 135000, weight: 17.3 },
            { symbol: 'RELIANCE', name: 'Reliance Industries', value: 105000, weight: 13.5 },
            { symbol: 'ICICIBANK', name: 'ICICI Bank', value: 95000, weight: 12.2 },
            { symbol: 'TCS', name: 'Tata Consultancy Services', value: 88000, weight: 11.3 },
            { symbol: 'INFY', name: 'Infosys', value: 82000, weight: 10.5 },
          ],
          recentBuys: [
            { symbol: 'HDFCBANK', name: 'HDFC Bank', quantity: 600000, date: '2026-05-04' },
            { symbol: 'RELIANCE', name: 'Reliance Industries', quantity: 400000, date: '2026-05-03' },
            { symbol: 'ICICIBANK', name: 'ICICI Bank', quantity: 350000, date: '2026-05-02' },
          ],
        },
      ];

      // Most bought stocks by big investors
      const mostBoughtStocks = [
        { symbol: 'RELIANCE', name: 'Reliance Industries', buyers: 12, totalQuantity: 1200000, avgBuyPrice: 2450 },
        { symbol: 'HDFCBANK', name: 'HDFC Bank', buyers: 11, totalQuantity: 1100000, avgBuyPrice: 1650 },
        { symbol: 'INFY', name: 'Infosys', buyers: 9, totalQuantity: 800000, avgBuyPrice: 1425 },
        { symbol: 'TCS', name: 'Tata Consultancy Services', buyers: 8, totalQuantity: 650000, avgBuyPrice: 3890 },
        { symbol: 'ICICIBANK', name: 'ICICI Bank', buyers: 8, totalQuantity: 600000, avgBuyPrice: 1080 },
        { symbol: 'TRENT', name: 'Trent', buyers: 6, totalQuantity: 400000, avgBuyPrice: 5800 },
        { symbol: 'BAJFINANCE', name: 'Bajaj Finance', buyers: 5, totalQuantity: 250000, avgBuyPrice: 7200 },
        { symbol: 'MARUTI', name: 'Maruti Suzuki', buyers: 4, totalQuantity: 150000, avgBuyPrice: 12500 },
      ];

      return {
        moneyFlow,
        bigInvestors,
        mostBoughtStocks,
      };
    } catch (error) {
      console.error('❌ Error in /api/bigmoney:', error);
      return { success: false, message: `Big money data fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`, error: 'FETCH_FAILED' };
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

export const startServer = async () => {
  try {
    // Connect to database
    await connectDatabase();
    console.log('✅ Database connected successfully');

    // Login to AngelOne
    await angelService.login();
    console.log('✅ AngelOne login successful');

    await hapiServer.start();
    console.log(`🚀 Server running on ${hapiServer.info.uri}`);

    // Schedule price update 30 minutes before market close (3:00 PM IST)
    schedulePriceUpdate();

    if (!isDashboardAuthConfigured()) {
      console.warn('⚠️ Dashboard auth is not fully configured. Set DASHBOARD_USERNAME, DASHBOARD_PASSWORD or DASHBOARD_PASSWORD_HASH, and JWT_SECRET.');
    }
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

const schedulePriceUpdate = () => {
  // Indian market closes at 3:30 PM IST, so update at 3:00 PM IST
  const updateSchedule = '0 15 * * 1-5'; // Cron expression: 3:00 PM IST, Monday-Friday
  
  console.log('📅 Scheduled price updates for 3:00 PM IST (Mon-Fri)');
  
  // In production, use a proper cron library like node-cron
  // For now, this is a placeholder for the scheduled task
  setInterval(() => {
    const now = new Date();
    const istTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const hours = istTime.getHours();
    const minutes = istTime.getMinutes();
    const day = istTime.getDay();

    // Check if it's 3:00 PM IST on a weekday
    if (day >= 1 && day <= 5 && hours === 15 && minutes === 0) {
      console.log('🔄 Running scheduled price update...');
      // Here you would fetch latest prices from AngelOne API and update your database
      // For mock data, we'll just log the action
    }
  }, 60000); // Check every minute
};
