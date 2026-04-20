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
    if (!isDashboardAuthConfigured()) {
      console.warn('⚠️ Dashboard auth is not fully configured. Set DASHBOARD_USERNAME, DASHBOARD_PASSWORD or DASHBOARD_PASSWORD_HASH, and JWT_SECRET.');
    }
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
