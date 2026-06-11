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
import User from './models/user.model.js';
import HotStock from './models/hot-stock.model.js';
import Portfolio from './models/portfolio.model.js';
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
import { normalizeSymbol, symbolsMatch } from './lib/symbol.js';
import TradeModel from './models/trade.model.js';
import TradeLearningModel from './models/trade-learning.model.js';
import instrumentService from './services/angel/instrument.service.js';
import newsService from './services/market/news.service.js';
import globalMacroService from './services/market/global-macro.service.js';
import marketScoutService from './services/market/market-scout.service.js';
import stockProfileService from './services/market/stock-profile.service.js';
import autoSellService from './services/portfolio/auto-sell.service.js';
import journalSyncService from './services/portfolio/journal-sync.service.js';
import pnlAnalyticsService from './services/portfolio/pnl-analytics.service.js';
import autoSellMonitorService from './services/portfolio/auto-sell-monitor.service.js';
import projectReportService from './services/report/project-report.service.js';
import AutoSellRunModel from './models/auto-sell-run.model.js';
import PositionAutoSellRule from './models/position-auto-sell-rule.model.js';
import {
  buildHoldingView,
  buildJournalCsv,
  buildPortfolioAnalytics,
  buildPortfolioMetrics,
  getIstDateKey,
  recordJournalEntry,
  savePortfolioSnapshot,
  type HoldingView,
} from './services/portfolio/portfolio-intelligence.service.js';
import sentimentAnalysisService from './services/ai/sentiment-analysis.service.js';
import pricePredictionService from './services/ai/price-prediction.service.js';
import patternRecognitionService from './services/ai/pattern-recognition.service.js';
import riskAssessmentService from './services/ai/risk-assessment.service.js';
import recommendationEngineService from './services/ai/recommendation-engine.service.js';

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
  id: string;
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

const formatDateForCandles = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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

const getCandlesForAnalysis = async (userId: string, apiKey?: string) => {
  const now = new Date();
  const from = getFromDate();
  console.log('📊 Fetching candles from:', formatDateForCandles(from), 'to:', formatDateForCandles(now))
  const candles = await angelService.getCandles(
    userId,
    'NIFTY',
    formatDateForCandles(from),
    formatDateForCandles(now),
    'ONE_DAY',
    apiKey
  );
  console.log(`📈 Candles received: ${candles.length}`)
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

const ensureAngelSession = async (user: User) => {
  if (!angelService.getJwtToken(user.username)) {
    await angelService.login(
      user.username,
      user.angelClientId,
      user.angelPin,
      user.angelTotpSecret || undefined,
      user.angelApiKey || undefined
    );
  }
};

const findUserHolding = async (userId: string, symbol: string) => {
  const rows = await Portfolio.findAll({ where: { userId } });
  return rows.find((row) => symbolsMatch(row.symbol, symbol)) ?? null;
};

const buildPortfolioFromDb = async (userId: string) => {
  const dbPortfolio = await Portfolio.findAll({
    where: { userId },
    order: [['createdAt', 'DESC']],
  });

  const holdings = dbPortfolio.map((holding) =>
    buildHoldingView({
      symbol: holding.symbol,
      name: holding.name,
      quantity: holding.quantity,
      averagePrice: Number(holding.averagePrice),
      currentPrice: Number(holding.currentPrice),
      exchange: holding.exchange,
      productType: holding.productType,
    })
  );

  const metrics = await buildPortfolioMetrics(userId, holdings);
  return { holdings, metrics, rows: dbPortfolio };
};

const syncPortfolioFromBroker = async (user: User) => {
  await ensureAngelSession(user);

  const holdings = await angelService.getPortfolioHoldings(
    user.username,
    user.angelApiKey || undefined
  );

  await Portfolio.destroy({ where: { userId: user.id } });

  for (const holding of holdings) {
    const symbol = normalizeSymbol(
      holding.tradingsymbol || holding.tradingSymbol || holding.symbol || ''
    );
    const quantity = Number(holding.quantity || 0);
    const averagePrice = Number(holding.averageprice || holding.avgPrice || holding.averagePrice || 0);
    const currentPrice = Number(holding.ltp || holding.lastPrice || 0);

    await Portfolio.create({
      userId: user.id,
      symbol,
      name: holding.companyname || holding.companyName || symbol,
      quantity,
      averagePrice,
      currentPrice,
      totalValue: quantity * currentPrice,
      profitLoss: quantity * (currentPrice - averagePrice),
      profitLossPercentage: averagePrice > 0 ? ((currentPrice - averagePrice) / averagePrice) * 100 : 0,
      exchange: holding.exchange || 'NSE',
      productType: holding.product || 'DELIVERY',
    });
  }

  const holdingViews = holdings
    .filter((holding) => Number(holding.quantity || 0) > 0)
    .map((holding) =>
      buildHoldingView({
        symbol: normalizeSymbol(
          holding.tradingsymbol || holding.tradingSymbol || holding.symbol || ''
        ),
        name: holding.companyname || holding.companyName || holding.tradingsymbol || holding.symbol || '',
        quantity: Number(holding.quantity || 0),
        averagePrice: Number(holding.averageprice || holding.avgPrice || holding.averagePrice || 0),
        currentPrice: Number(holding.ltp || holding.lastPrice || 0),
        exchange: holding.exchange || 'NSE',
        productType: holding.product || 'DELIVERY',
      })
    );

  const metrics = await buildPortfolioMetrics(user.id, holdingViews);
  await savePortfolioSnapshot(user.id, metrics, 'INTRADAY');
  return { holdings: holdingViews, metrics };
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

  if (!username || !password) {
    return null;
  }

  // Try to authenticate with database user
  const user = await User.findOne({ where: { username } });
  if (user) {
    const passwordMatches = await bcrypt.compare(password, user.password);
    if (passwordMatches) {
      return { username: user.username, id: user.id };
    }
  }

  // Fallback to configured credentials for backward compatibility
  const configuredCredentials = getDashboardCredentials();
  if (!safeEqual(username, configuredCredentials.username)) {
    return null;
  }

  const passwordMatches = await validateDashboardPassword(password);
  if (!passwordMatches) {
    return null;
  }

  return { username: configuredCredentials.username, id: '' };
};

const createDashboardToken = (user: AuthenticatedUser) =>
  jwt.sign({ sub: user.username, id: user.id }, getJwtSecret(), { expiresIn: AUTH_TOKEN_TTL });

const verifyDashboardToken = (token: string): AuthenticatedUser => {
  const decoded = jwt.verify(token, getJwtSecret());

  if (typeof decoded === 'string' || typeof (decoded as DashboardJwtPayload).sub !== 'string') {
    throw new Error('Invalid token payload');
  }

  const payload = decoded as DashboardJwtPayload;
  return { username: payload.sub, id: (payload as any).id || '' };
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

  // Allow registration and login endpoints without auth check
  if (request.path === '/api/auth/register' || request.path === '/api/auth/login' || request.path === AUTH_LOGIN_PATH) {
    return h.continue;
  }

  if (!request.path.startsWith('/api/')) {
    return h.continue;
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
    try {
      console.log('🔐 Login request received');
      const { username, password } = request.payload as {
        username: string;
        password: string;
      };

      // Check if JWT_SECRET is configured
      if (!getJwtSecret()) {
        console.error('❌ JWT_SECRET is not configured');
        return h.response({
          success: false,
          message: 'Server configuration error: JWT_SECRET is not set.',
        }).code(500);
      }

      console.log('👤 Looking up user:', username);

      // Fetch user from database
      const user = await User.findOne({ where: { username: username.trim() } });
      if (!user) {
        console.warn('⚠️ User not found:', username);
        return h.response({
          success: false,
          message: 'Invalid username or password.',
        }).code(401);
      }

      console.log('🔑 Verifying password');
      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password);
      if (!isValidPassword) {
        console.warn('⚠️ Invalid password for user:', username);
        return h.response({
          success: false,
          message: 'Invalid username or password.',
        }).code(401);
      }

      console.log('✅ Login successful for user:', username);
      return {
        success: true,
        token: createDashboardToken({ username: user.username, id: user.id }),
        expiresIn: AUTH_TOKEN_TTL,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
        },
      };
    } catch (error) {
      console.error('❌ Error in login:', error);
      return h.response({
        success: false,
        message: 'Login failed. Please try again.',
      }).code(500);
    }
  }
});

// Register endpoint
hapiServer.route({
  method: 'POST',
  path: '/api/auth/register',
  handler: async (request, h) => {
    try {
      console.log('📝 Registration request received');
      const { username, email, password, angelClientId, angelPin, angelTotpSecret, angelApiKey } = request.payload as {
        username: string;
        email?: string;
        password: string;
        angelClientId: string;
        angelPin: string;
        angelTotpSecret?: string;
        angelApiKey?: string;
      };

      console.log('📋 Registration data:', { username, email, angelClientId: angelClientId ? '***' : undefined });

      if (!username || !password || !angelClientId || !angelPin) {
        console.warn('⚠️ Missing required fields');
        return h.response({
          success: false,
          message: 'Username, password, Angel One Client ID, and PIN are required.',
        }).code(400);
      }

      // Check if user already exists
      console.log('🔍 Checking if user exists:', username.trim());
      const existingUser = await User.findOne({ where: { username: username.trim() } });
      if (existingUser) {
        console.warn('⚠️ User already exists:', username);
        return h.response({
          success: false,
          message: 'Username already exists.',
        }).code(409);
      }

      console.log('🔐 Hashing password');
      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      console.log('👤 Creating user in database');
      // Create user
      const newUser = await User.create({
        username: username.trim(),
        password: hashedPassword,
        email: email?.trim() || undefined,
        angelClientId: angelClientId.trim(),
        angelPin: angelPin.trim(),
        angelTotpSecret: angelTotpSecret?.trim() || undefined,
        angelApiKey: angelApiKey?.trim() || undefined,
      });

      console.log('✅ User created successfully:', newUser.id);

      return h.response({
        success: true,
        message: 'User registered successfully.',
        user: {
          id: newUser.id,
          username: newUser.username,
          email: newUser.email,
        },
      }).code(201);
    } catch (error) {
      console.error('❌ Error in register:', error);
      console.error('❌ Error details:', JSON.stringify(error, null, 2));
      return h.response({
        success: false,
        message: `Registration failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      }).code(500);
    }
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
  handler: async (request, h) => {
    const token = extractBearerToken(request.headers.authorization);
    const user = verifyDashboardToken(token!);
    
    // Fetch user from database to get Angel One credentials
    const dbUser = await User.findOne({ where: { username: user.username } });
    if (!dbUser) {
      return { success: false, message: 'User not found' };
    }

    // Login to Angel One if not already logged in
    if (!angelService.getJwtToken(user.username)) {
      await angelService.login(
        user.username,
        dbUser.angelClientId,
        dbUser.angelPin,
        dbUser.angelTotpSecret || undefined,
        dbUser.angelApiKey || undefined
      );
    }

    const quote = await angelService.getQuote(user.username, dbUser.angelApiKey || undefined);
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
  handler: async (request, h) => {
    const token = extractBearerToken(request.headers.authorization);
    const user = verifyDashboardToken(token!);
    
    // Fetch user from database to get Angel One credentials
    const dbUser = await User.findOne({ where: { username: user.username } });
    if (!dbUser) {
      return h.response({ success: false, message: 'User not found' }).code(404);
    }

    // Login to Angel One if not already logged in
    if (!angelService.getJwtToken(user.username)) {
      await angelService.login(
        user.username,
        dbUser.angelClientId,
        dbUser.angelPin,
        dbUser.angelTotpSecret || undefined,
        dbUser.angelApiKey || undefined
      );
    }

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
        const price = await angelService.getQuote(user.username, dbUser.angelApiKey || undefined);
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

// Hot stocks endpoints
hapiServer.route({
  method: 'GET',
  path: '/api/hotstocks',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Get user ID from database
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }
      
      const hotStocks = await HotStock.findAll({
        where: { userId: dbUser.id },
        order: [['createdAt', 'DESC']],
      });

      return hotStocks.map(stock => ({
        id: stock.id,
        symbol: stock.symbol,
        name: stock.name,
        price: stock.price,
        change: stock.change,
        changePercent: stock.changePercent,
        volume: stock.volume,
        index: stock.index,
        marketCap: stock.marketCap,
        exchange: stock.exchange,
        bullish: stock.bullish,
        nearATH: stock.nearATH,
        high52Week: stock.high52Week,
      }));
    } catch (error) {
      console.error('❌ Error fetching hot stocks:', error);
      return { success: false, message: 'Failed to fetch hot stocks' };
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/hotstocks',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Get user ID from database
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }
      
      const { symbol, name, price, change, changePercent, volume, index, marketCap, exchange, bullish, nearATH, high52Week } = request.payload as {
        symbol: string;
        name: string;
        price: number;
        change: number;
        changePercent: number;
        volume: number;
        index: string;
        marketCap: string;
        exchange: string;
        bullish: boolean;
        nearATH: boolean;
        high52Week: number;
      };

      // Check if stock already exists for this user
      const existing = await HotStock.findOne({ where: { userId: dbUser.id, symbol } });
      if (existing) {
        return h.response({ success: false, message: 'Stock already in hot stocks' }).code(409);
      }

      const hotStock = await HotStock.create({
        userId: dbUser.id,
        symbol,
        name,
        price,
        change,
        changePercent,
        volume,
        index,
        marketCap,
        exchange,
        bullish,
        nearATH,
        high52Week,
      });

      return h.response({
        success: true,
        stock: {
          id: hotStock.id,
          symbol: hotStock.symbol,
          name: hotStock.name,
          price: hotStock.price,
          change: hotStock.change,
          changePercent: hotStock.changePercent,
          volume: hotStock.volume,
          index: hotStock.index,
          marketCap: hotStock.marketCap,
          exchange: hotStock.exchange,
          bullish: hotStock.bullish,
          nearATH: hotStock.nearATH,
          high52Week: hotStock.high52Week,
        },
      }).code(201);
    } catch (error) {
      console.error('❌ Error adding hot stock:', error);
      return h.response({ success: false, message: 'Failed to add hot stock' }).code(500);
    }
  }
});

hapiServer.route({
  method: 'DELETE',
  path: '/api/hotstocks/{symbol}',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Get user ID from database
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }
      
      const { symbol } = request.params;
      
      const deleted = await HotStock.destroy({
        where: { userId: dbUser.id, symbol },
      });

      if (deleted === 0) {
        return { success: false, message: 'Stock not found' };
      }

      return { success: true, message: 'Stock removed from hot stocks' };
    } catch (error) {
      console.error('❌ Error removing hot stock:', error);
      return { success: false, message: 'Failed to remove hot stock' };
    }
  }
});

hapiServer.route({
  method: 'DELETE',
  path: '/api/hotstocks',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Get user ID from database
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }
      
      await HotStock.destroy({
        where: { userId: dbUser.id },
      });

      return { success: true, message: 'All hot stocks cleared' };
    } catch (error) {
      console.error('❌ Error clearing hot stocks:', error);
      return { success: false, message: 'Failed to clear hot stocks' };
    }
  }
});

// Buy stock endpoint
hapiServer.route({
  method: 'POST',
  path: '/api/trade/buy',
  handler: async (request, h) => {
    try {
      const { symbol, quantity, price } = request.payload as {
        symbol: string
        quantity: number
        price: number
      }

      console.log(`📈 Buy order request: ${symbol} x${quantity} @ ₹${price}`)

      // In production, this would place an actual order with Angel One
      // For now, we'll return a success response
      return {
        success: true,
        message: `Buy order placed for ${quantity} shares of ${symbol} at ₹${price}`,
        order: {
          symbol,
          quantity,
          price,
          type: 'BUY',
          status: 'PLACED',
          timestamp: new Date().toISOString()
        }
      }
    } catch (error) {
      console.error('❌ Error in buy order:', error)
      return {
        success: false,
        message: `Buy order failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }
    }
  }
})

// Sell stock endpoint
hapiServer.route({
  method: 'POST',
  path: '/api/trade/sell',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const { symbol, quantity, price } = request.payload as {
        symbol: string
        quantity: number
        price: number
      }

      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      await ensureAngelSession(dbUser);

      const portfolioRow = await Portfolio.findOne({
        where: { userId: dbUser.id, symbol },
        order: [['updatedAt', 'DESC']],
      });

      if (!portfolioRow) {
        return h.response({ success: false, message: 'Holding not found in portfolio cache' }).code(404);
      }

      const instrument = await instrumentService.resolveInstrument(symbol, portfolioRow.exchange);
      if (!instrument) {
        return h.response({ success: false, message: `Instrument token not found for ${symbol}` }).code(400);
      }

      const exitPrice = Number(price || portfolioRow.currentPrice);
      const order = await orderService.placeOrder(dbUser.username, {
        token: instrument.token,
        symbol: instrument.symbol,
        quantity,
        orderType: 'SELL',
        exchange: instrument.exchange,
        productType: portfolioRow.productType,
        apiKey: dbUser.angelApiKey || undefined,
      });

      const journalEntry = await recordJournalEntry({
        userId: dbUser.id,
        symbol: portfolioRow.symbol,
        name: portfolioRow.name,
        exchange: portfolioRow.exchange,
        productType: portfolioRow.productType,
        quantity,
        averagePrice: Number(portfolioRow.averagePrice),
        exitPrice,
        reason: 'MANUAL_SELL',
        source: 'MANUAL',
        soldAt: new Date(),
        orderId: order.orderId,
      });

      return {
        success: true,
        message: `Sell order placed for ${quantity} shares of ${symbol} at ₹${exitPrice}`,
        order: {
          symbol: portfolioRow.symbol,
          quantity,
          price: exitPrice,
          type: 'SELL',
          status: order.status,
          orderId: order.orderId,
          timestamp: new Date().toISOString()
        },
        journalEntryId: journalEntry.id,
      }
    } catch (error) {
      console.error('❌ Error in sell order:', error)
      return {
        success: false,
        message: `Sell order failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }
    }
  }
})

hapiServer.route({
  method: 'GET',
  path: '/api/chart',
  handler: async (request, h) => {
    try {
      const timeframe = (request.query.timeframe as string) || '15M';
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Fetch user from database to get Angel One credentials
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return { success: false, message: 'User not found' };
      }

      // Login to Angel One if not already logged in
      if (!angelService.getJwtToken(user.username)) {
        await angelService.login(
          user.username,
          dbUser.angelClientId,
          dbUser.angelPin,
          dbUser.angelTotpSecret || undefined,
          dbUser.angelApiKey || undefined
        );
      }

      const now = new Date();
      let fromDate: Date;
      let interval: string;

      if (timeframe === '1M') {
        interval = 'ONE_MONTH';
        fromDate = new Date(now.getTime() - 20 * 365 * 24 * 60 * 60 * 1000); // 20 years
      } else if (timeframe === '1W') {
        interval = 'ONE_WEEK';
        fromDate = new Date(now.getTime() - 10 * 365 * 24 * 60 * 60 * 1000); // 10 years
      } else if (timeframe === '1D') {
        interval = 'ONE_DAY';
        fromDate = new Date(now.getTime() - 5 * 365 * 24 * 60 * 60 * 1000); // 5 years
      } else {
        interval = 'FIFTEEN_MINUTE';
        fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days
      }

      let candles = await angelService.getCandles(
        user.username,
        'NIFTY',
        formatDateForCandles(fromDate),
        formatDateForCandles(now),
        interval,
        dbUser.angelApiKey || undefined
      );

      // Clean timestamps for UI mapping
      candles = candles.map(c => ({
          ...c,
          timestamp: timeframe === '15M' ? c.timestamp : String(c.timestamp).split('T')[0]
      }));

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

let cachedStocks: any[] | null = null;
let stocksCacheTime = 0;

hapiServer.route({
  method: 'GET',
  path: '/api/watchlist',
  handler: async (request, h) => {
    try {
      const index = request.query.index as string | undefined;
      const page = parseInt((request.query.page as string) || '1', 10);
      const limit = parseInt((request.query.limit as string) || '50', 10);

      // Generate expanded mock data with Nifty50, Nifty250, Nifty500, Midcaps, Smallcaps
      const generateStocks = () => {
        const stocks: any[] = [];
        
        // Nifty50 actual stocks
        const nifty50Stocks = [
          { symbol: 'RELIANCE', name: 'Reliance Industries', price: 2450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'TCS', name: 'Tata Consultancy Services', price: 3890, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'HDFCBANK', name: 'HDFC Bank', price: 1650, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'INFY', name: 'Infosys', price: 1425, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ICICIBANK', name: 'ICICI Bank', price: 1080, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'SBIN', name: 'State Bank of India', price: 780, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'BHARTIARTL', name: 'Bharti Airtel', price: 1350, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ITC', name: 'ITC Limited', price: 450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', price: 1780, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'LT', name: 'Larsen & Toubro', price: 3450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'AXISBANK', name: 'Axis Bank', price: 1120, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'HCLTECH', name: 'HCL Technologies', price: 1280, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ASIANPAINT', name: 'Asian Paints', price: 2980, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'MARUTI', name: 'Maruti Suzuki', price: 12500, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'NTPC', name: 'NTPC Limited', price: 340, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical', price: 1680, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'TITAN', name: 'Titan Company', price: 3450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'BAJFINANCE', name: 'Bajaj Finance', price: 7200, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'WIPRO', name: 'Wipro Limited', price: 460, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ULTRACEMCO', name: 'UltraTech Cement', price: 10250, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'M&M', name: 'Mahindra & Mahindra', price: 2450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ADANIPORTS', name: 'Adani Ports', price: 820, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv', price: 1650, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'DIVISLAB', name: 'Divis Laboratories', price: 3890, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'CIPLA', name: 'Cipla', price: 1450, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'DRREDDY', name: 'Dr Reddy Labs', price: 6780, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'GRASIM', name: 'Grasim Industries', price: 1890, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'TATAMOTORS', name: 'Tata Motors', price: 920, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'ONGC', name: 'Oil and Natural Gas Corp', price: 180, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'OIL', name: 'Oil India', price: 520, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals', price: 6780, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'PIDILITIND', name: 'Pidilite Industries', price: 2850, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'POWERGRID', name: 'Power Grid Corporation', price: 280, marketCap: 'LARGE_CAP', exchange: 'NSE' },
          { symbol: 'TATASTEEL', name: 'Tata Steel', price: 145, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'HINDALCO', name: 'Hindalco Industries', price: 580, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'JSWSTEEL', name: 'JSW Steel', price: 920, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'GAIL', name: 'GAIL India', price: 220, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'BERGEPAINT', name: 'Berger Paints', price: 580, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'DABUR', name: 'Dabur India', price: 580, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'EICHERMOT', name: 'Eicher Motors', price: 4120, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'GODREJPROP', name: 'Godrej Properties', price: 2450, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank', price: 85, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'LUPIN', name: 'Lupin', price: 1250, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'SHREECEM', name: 'Shree Cement', price: 24500, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'TRENT', name: 'Trent', price: 5800, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'VOLTAS', name: 'Voltas', price: 980, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'ZEEL', name: 'Zee Entertainment', price: 180, marketCap: 'MID_CAP', exchange: 'NSE' },
          { symbol: 'JUBLFOOD', name: 'Jubilant FoodWorks', price: 580, marketCap: 'SMALL_CAP', exchange: 'NSE' },
          { symbol: 'MUTHOOTFIN', name: 'Muthoot Finance', price: 1250, marketCap: 'SMALL_CAP', exchange: 'NSE' },
          { symbol: 'NAUKRI', name: 'Naukri', price: 5800, marketCap: 'SMALL_CAP', exchange: 'NSE' },
          { symbol: 'PEL', name: 'Pel', price: 380, marketCap: 'SMALL_CAP', exchange: 'NSE' },
          { symbol: 'RELAXO', name: 'Relaxo Footwears', price: 890, marketCap: 'SMALL_CAP', exchange: 'NSE' },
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
            exchange: stock.exchange,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: stock.price * (1 + Math.random() * 0.1),
          });
        });

        // Additional Nifty100 stocks (51-100)
        const nifty100Additional = [
          { symbol: 'TATASTEEL', exchange: 'NSE' },
          { symbol: 'HINDALCO', exchange: 'NSE' },
          { symbol: 'JSWSTEEL', exchange: 'NSE' },
          { symbol: 'GAIL', exchange: 'NSE' },
          { symbol: 'BERGEPAINT', exchange: 'NSE' },
          { symbol: 'DABUR', exchange: 'NSE' },
          { symbol: 'EICHERMOT', exchange: 'NSE' },
          { symbol: 'GODREJPROP', exchange: 'NSE' },
          { symbol: 'IDFCFIRSTB', exchange: 'NSE' },
          { symbol: 'LUPIN', exchange: 'NSE' },
          { symbol: 'SHREECEM', exchange: 'NSE' },
          { symbol: 'TRENT', exchange: 'NSE' },
          { symbol: 'VOLTAS', exchange: 'NSE' },
          { symbol: 'ZEEL', exchange: 'NSE' },
          { symbol: 'JUBLFOOD', exchange: 'NSE' },
          { symbol: 'MUTHOOTFIN', exchange: 'NSE' },
          { symbol: 'NAUKRI', exchange: 'NSE' },
          { symbol: 'PEL', exchange: 'NSE' },
          { symbol: 'RELAXO', exchange: 'NSE' },
          { symbol: 'COALINDIA', exchange: 'NSE' },
          { symbol: 'BPCL', exchange: 'NSE' },
          { symbol: 'OBEROIRLTY', exchange: 'NSE' },
          { symbol: 'BRITANNIA', exchange: 'NSE' },
          { symbol: 'HINDUNILVR', exchange: 'NSE' },
          { symbol: 'UPL', exchange: 'NSE' },
          { symbol: 'NESTLEIND', exchange: 'NSE' },
          { symbol: 'MCDOWELL-N', exchange: 'NSE' },
          { symbol: 'DMART', exchange: 'NSE' },
          { symbol: 'SBILIFE', exchange: 'NSE' },
          { symbol: 'HEROMOTOCO', exchange: 'NSE' },
          { symbol: 'DIVISLAB', exchange: 'NSE' },
          { symbol: 'CIPLA', exchange: 'NSE' },
          { symbol: 'DRREDDY', exchange: 'NSE' },
          { symbol: 'GRASIM', exchange: 'NSE' },
          { symbol: 'TATAMOTORS', exchange: 'NSE' },
          { symbol: 'ONGC', exchange: 'NSE' },
          { symbol: 'APOLLOHOSP', exchange: 'NSE' },
          { symbol: 'PIDILITIND', exchange: 'NSE' },
          { symbol: 'POWERGRID', exchange: 'NSE' },
          { symbol: 'BAJAJ-AUTO', exchange: 'NSE' },
        ];
        
        nifty100Additional.forEach((stock, i) => {
          const price = 300 + Math.random() * 5000;
          const change = (Math.random() - 0.4) * 80;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          
          stocks.push({
            symbol: stock.symbol,
            name: `${stock.symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 30000000),
            index: 'NIFTY100',
            marketCap: i < 15 ? 'LARGE_CAP' : 'MID_CAP',
            exchange: stock.exchange,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        // Nifty250 stocks (101-250)
        const nifty250Stocks = [
          { symbol: 'ADANIENT', exchange: 'NSE' },
          { symbol: 'ADANIPORTS', exchange: 'NSE' },
          { symbol: 'ADANITRANS', exchange: 'NSE' },
          { symbol: 'ADANIGREEN', exchange: 'NSE' },
          { symbol: 'ADANIGAS', exchange: 'NSE' },
          { symbol: 'ADANIPORTS', exchange: 'NSE' },
          { symbol: 'ADANIPOWER', exchange: 'NSE' },
          { symbol: 'AMBUJACEM', exchange: 'NSE' },
          { symbol: 'AUROPHARMA', exchange: 'NSE' },
          { symbol: 'AUBANK', exchange: 'NSE' },
          { symbol: 'BANKBARODA', exchange: 'NSE' },
          { symbol: 'BHEL', exchange: 'NSE' },
          { symbol: 'BIOCON', exchange: 'NSE' },
          { symbol: 'BOSCHLTD', exchange: 'NSE' },
          { symbol: 'CANBK', exchange: 'NSE' },
          { symbol: 'CHOLAHLDNG', exchange: 'NSE' },
          { symbol: 'CIPLA', exchange: 'NSE' },
          { symbol: 'COALINDIA', exchange: 'NSE' },
          { symbol: 'COLPAL', exchange: 'NSE' },
          { symbol: 'CONCOR', exchange: 'NSE' },
          { symbol: 'CUMMINSIND', exchange: 'NSE' },
          { symbol: 'DIXON', exchange: 'NSE' },
          { symbol: 'DLF', exchange: 'NSE' },
          { symbol: 'DMART', exchange: 'NSE' },
          { symbol: 'EICHERMOT', exchange: 'NSE' },
          { symbol: 'EXIDEIND', exchange: 'NSE' },
          { symbol: 'FEDERALBNK', exchange: 'NSE' },
          { symbol: 'GAIL', exchange: 'NSE' },
          { symbol: 'GLENMARK', exchange: 'NSE' },
          { symbol: 'GMRINFRA', exchange: 'NSE' },
          { symbol: 'GODREJCP', exchange: 'NSE' },
          { symbol: 'GODREJPROP', exchange: 'NSE' },
          { symbol: 'GRANULES', exchange: 'NSE' },
          { symbol: 'GUJGASLTD', exchange: 'NSE' },
          { symbol: 'HAVELLS', exchange: 'NSE' },
          { symbol: 'HCLTECH', exchange: 'NSE' },
          { symbol: 'HDFCAMC', exchange: 'NSE' },
          { symbol: 'HDFCLIFE', exchange: 'NSE' },
          { symbol: 'HEROMOTOCO', exchange: 'NSE' },
          { symbol: 'HINDALCO', exchange: 'NSE' },
          { symbol: 'HINDPETRO', exchange: 'NSE' },
          { symbol: 'HINDUSTANUNILEVER', exchange: 'NSE' },
          { symbol: 'HINDZINC', exchange: 'NSE' },
          { symbol: 'IBULHSGFIN', exchange: 'NSE' },
          { symbol: 'ICICIGI', exchange: 'NSE' },
          { symbol: 'ICICIPRULI', exchange: 'NSE' },
          { symbol: 'IDFC', exchange: 'NSE' },
          { symbol: 'IDFCFIRSTB', exchange: 'NSE' },
          { symbol: 'IGL', exchange: 'NSE' },
          { symbol: 'INDIGO', exchange: 'NSE' },
          { symbol: 'INDUSINDBK', exchange: 'NSE' },
          { symbol: 'INFRATEL', exchange: 'NSE' },
          { symbol: 'INFY', exchange: 'NSE' },
          { symbol: 'IOC', exchange: 'NSE' },
          { symbol: 'IPCALAB', exchange: 'NSE' },
          { symbol: 'ITC', exchange: 'NSE' },
          { symbol: 'JINDALSTEL', exchange: 'NSE' },
          { symbol: 'JINDALSAW', exchange: 'NSE' },
          { symbol: 'JKCEMENT', exchange: 'NSE' },
          { symbol: 'JUBLFOOD', exchange: 'NSE' },
          { symbol: 'JUBLPHARMA', exchange: 'NSE' },
          { symbol: 'KOTAKBANK', exchange: 'NSE' },
          { symbol: 'LALPATHLAB', exchange: 'NSE' },
          { symbol: 'LICHSGFIN', exchange: 'NSE' },
          { symbol: 'LT', exchange: 'NSE' },
          { symbol: 'LTI', exchange: 'NSE' },
          { symbol: 'LTIM', exchange: 'NSE' },
          { symbol: 'LUPIN', exchange: 'NSE' },
          { symbol: 'M&M', exchange: 'NSE' },
          { symbol: 'M&MFIN', exchange: 'NSE' },
          { symbol: 'MANAPPURAM', exchange: 'NSE' },
          { symbol: 'MARICO', exchange: 'NSE' },
          { symbol: 'MARUTI', exchange: 'NSE' },
          { symbol: 'MCDOWELL-N', exchange: 'NSE' },
          { symbol: 'METROPOLIS', exchange: 'NSE' },
          { symbol: 'MFSL', exchange: 'NSE' },
          { symbol: 'MGL', exchange: 'NSE' },
          { symbol: 'MINDTREE', exchange: 'NSE' },
          { symbol: 'MOTHERSON', exchange: 'NSE' },
          { symbol: 'MRF', exchange: 'NSE' },
          { symbol: 'MUTHOOTFIN', exchange: 'NSE' },
          { symbol: 'NAUKRI', exchange: 'NSE' },
          { symbol: 'NAVINFLUOR', exchange: 'NSE' },
          { symbol: 'NESTLEIND', exchange: 'NSE' },
          { symbol: 'NMDC', exchange: 'NSE' },
          { symbol: 'NTPC', exchange: 'NSE' },
          { symbol: 'OBEROIRLTY', exchange: 'NSE' },
          { symbol: 'OFSS', exchange: 'NSE' },
          { symbol: 'ONGC', exchange: 'NSE' },
          { symbol: 'PAGEIND', exchange: 'NSE' },
          { symbol: 'PEL', exchange: 'NSE' },
          { symbol: 'PETRONET', exchange: 'NSE' },
          { symbol: 'PFC', exchange: 'NSE' },
          { symbol: 'PGHL', exchange: 'NSE' },
          { symbol: 'PIDILITIND', exchange: 'NSE' },
          { symbol: 'PNB', exchange: 'NSE' },
          { symbol: 'POWERGRID', exchange: 'NSE' },
          { symbol: 'PVRINOX', exchange: 'NSE' },
          { symbol: 'RAMCOCEM', exchange: 'NSE' },
          { symbol: 'RBLBANK', exchange: 'NSE' },
          { symbol: 'RECLTD', exchange: 'NSE' },
          { symbol: 'RELIANCE', exchange: 'NSE' },
          { symbol: 'SAIL', exchange: 'NSE' },
          { symbol: 'SBICARD', exchange: 'NSE' },
          { symbol: 'SBILIFE', exchange: 'NSE' },
          { symbol: 'SBIN', exchange: 'NSE' },
          { symbol: 'SHREECEM', exchange: 'NSE' },
          { symbol: 'SHRIRAMFIN', exchange: 'NSE' },
          { symbol: 'SIEMENS', exchange: 'NSE' },
          { symbol: 'SRF', exchange: 'NSE' },
          { symbol: 'SRTRANSFIN', exchange: 'NSE' },
          { symbol: 'SUNPHARMA', exchange: 'NSE' },
          { symbol: 'SUNTV', exchange: 'NSE' },
          { symbol: 'SUPRAJIT', exchange: 'NSE' },
          { symbol: 'SUZLON', exchange: 'NSE' },
          { symbol: 'SYNGENE', exchange: 'NSE' },
          { symbol: 'TATACHEM', exchange: 'NSE' },
          { symbol: 'TATACONSUM', exchange: 'NSE' },
          { symbol: 'TATAMOTORS', exchange: 'NSE' },
          { symbol: 'TATAPOWER', exchange: 'NSE' },
          { symbol: 'TATASTEEL', exchange: 'NSE' },
          { symbol: 'TCS', exchange: 'NSE' },
          { symbol: 'TECHM', exchange: 'NSE' },
          { symbol: 'TITAN', exchange: 'NSE' },
          { symbol: 'TORNTPHARM', exchange: 'NSE' },
          { symbol: 'TORNTPOWER', exchange: 'NSE' },
          { symbol: 'TRENT', exchange: 'NSE' },
          { symbol: 'TTKPRESTIG', exchange: 'NSE' },
          { symbol: 'TVSMOTOR', exchange: 'NSE' },
          { symbol: 'UBL', exchange: 'NSE' },
          { symbol: 'ULTRACEMCO', exchange: 'NSE' },
        ];
        
        nifty250Stocks.forEach((stock, i) => {
          const price = 100 + Math.random() * 3000;
          const change = (Math.random() - 0.4) * 60;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          const marketCap = i < 150 ? 'LARGE_CAP' : 'MID_CAP';
          
          stocks.push({
            symbol: stock.symbol,
            name: `${stock.symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 20000000),
            index: 'NIFTY250',
            marketCap,
            exchange: stock.exchange,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        // Nifty500 additional stocks (251-500)
        const nifty500Additional = [
          { symbol: '3MINDIA', exchange: 'NSE' },
          { symbol: 'AARTIDRUGS', exchange: 'NSE' },
          { symbol: 'AARTIIND', exchange: 'NSE' },
          { symbol: 'AAVAS', exchange: 'NSE' },
          { symbol: 'ABB', exchange: 'NSE' },
          { symbol: 'ABCAPITAL', exchange: 'BSE' },
          { symbol: 'ABFRL', exchange: 'NSE' },
          { symbol: 'ACC', exchange: 'NSE' },
          { symbol: 'ADANIGAS', exchange: 'NSE' },
          { symbol: 'ADANIGREEN', exchange: 'NSE' },
          { symbol: 'ADANIPORTS', exchange: 'NSE' },
          { symbol: 'ADANIPOWER', exchange: 'NSE' },
          { symbol: 'ADANITRANS', exchange: 'NSE' },
          { symbol: 'AEGISCHEM', exchange: 'NSE' },
          { symbol: 'AIAENG', exchange: 'NSE' },
          { symbol: 'AJANTPHARM', exchange: 'NSE' },
          { symbol: 'AKSHARCHF', exchange: 'NSE' },
          { symbol: 'ALOKINDS', exchange: 'NSE' },
          { symbol: 'AMARAJABAT', exchange: 'NSE' },
          { symbol: 'AMBER', exchange: 'NSE' },
          { symbol: 'AMBUJACEM', exchange: 'NSE' },
          { symbol: 'APARINDS', exchange: 'NSE' },
          { symbol: 'APLLTD', exchange: 'NSE' },
          { symbol: 'APOLLOHOSP', exchange: 'NSE' },
          { symbol: 'APOLLOTYRE', exchange: 'NSE' },
          { symbol: 'ARVIND', exchange: 'NSE' },
          { symbol: 'ASAHIINDIA', exchange: 'NSE' },
          { symbol: 'ASIANPAINT', exchange: 'NSE' },
          { symbol: 'ASTERDM', exchange: 'NSE' },
          { symbol: 'ASTRAL', exchange: 'NSE' },
          { symbol: 'ATUL', exchange: 'NSE' },
          { symbol: 'AUROPHARMA', exchange: 'NSE' },
          { symbol: 'AVANTIFEED', exchange: 'NSE' },
          { symbol: 'AXISBANK', exchange: 'NSE' },
          { symbol: 'BAJAJ-AUTO', exchange: 'NSE' },
          { symbol: 'BAJAJFINSV', exchange: 'NSE' },
          { symbol: 'BAJFINANCE', exchange: 'NSE' },
          { symbol: 'BALKRISIND', exchange: 'NSE' },
          { symbol: 'BALRAMCHIN', exchange: 'NSE' },
          { symbol: 'BANDHANBNK', exchange: 'NSE' },
          { symbol: 'BANKBARODA', exchange: 'NSE' },
          { symbol: 'BATAINDIA', exchange: 'NSE' },
          { symbol: 'BAYERCROP', exchange: 'NSE' },
          { symbol: 'BBTC', exchange: 'BSE' },
          { symbol: 'BCG', exchange: 'BSE' },
          { symbol: 'BEL', exchange: 'NSE' },
          { symbol: 'BEML', exchange: 'NSE' },
          { symbol: 'BERGEPAINT', exchange: 'NSE' },
          { symbol: 'BHEL', exchange: 'NSE' },
          { symbol: 'BHARATFORG', exchange: 'NSE' },
          { symbol: 'BHARATRAS', exchange: 'NSE' },
          { symbol: 'BIOCON', exchange: 'NSE' },
          { symbol: 'BIRLACORPN', exchange: 'NSE' },
          { symbol: 'BLS', exchange: 'NSE' },
          { symbol: 'BOSCHLTD', exchange: 'NSE' },
          { symbol: 'BPCL', exchange: 'NSE' },
          { symbol: 'BRITANNIA', exchange: 'NSE' },
          { symbol: 'BSE', exchange: 'BSE' },
          { symbol: 'CASTROLIND', exchange: 'NSE' },
          { symbol: 'CCL', exchange: 'NSE' },
          { symbol: 'CEATLTD', exchange: 'NSE' },
          { symbol: 'CENTRALBK', exchange: 'NSE' },
          { symbol: 'CENTURYTEX', exchange: 'NSE' },
          { symbol: 'CERA', exchange: 'NSE' },
          { symbol: 'CHAMBLFERT', exchange: 'NSE' },
          { symbol: 'CHOLAHLDNG', exchange: 'NSE' },
          { symbol: 'CIPLA', exchange: 'NSE' },
          { symbol: 'COALINDIA', exchange: 'NSE' },
          { symbol: 'COCHINSHIP', exchange: 'NSE' },
          { symbol: 'COLPAL', exchange: 'NSE' },
          { symbol: 'CONCOR', exchange: 'NSE' },
          { symbol: 'COROMANDEL', exchange: 'NSE' },
          { symbol: 'CROMPTON', exchange: 'NSE' },
          { symbol: 'CUB', exchange: 'NSE' },
          { symbol: 'CUMMINSIND', exchange: 'NSE' },
          { symbol: 'DABUR', exchange: 'NSE' },
          { symbol: 'DALBHARAT', exchange: 'NSE' },
          { symbol: 'DALMIABHAJ', exchange: 'NSE' },
          { symbol: 'DCMSHRIRAM', exchange: 'NSE' },
          { symbol: 'DEEPAKNTR', exchange: 'NSE' },
          { symbol: 'DELTACORP', exchange: 'NSE' },
          { symbol: 'DIXON', exchange: 'NSE' },
          { symbol: 'DLF', exchange: 'NSE' },
          { symbol: 'DMART', exchange: 'NSE' },
          { symbol: 'DODGE', exchange: 'NSE' },
          { symbol: 'DPABHAVESHI', exchange: 'NSE' },
          { symbol: 'DRREDDY', exchange: 'NSE' },
          { symbol: 'DURABLEORG', exchange: 'NSE' },
          { symbol: 'EICHERMOT', exchange: 'NSE' },
          { symbol: 'EIDPARRY', exchange: 'NSE' },
          { symbol: 'EIHOTEL', exchange: 'NSE' },
          { symbol: 'EMAMI', exchange: 'NSE' },
          { symbol: 'ENDURANCE', exchange: 'NSE' },
          { symbol: 'ENGINERSIN', exchange: 'NSE' },
          { symbol: 'EPL', exchange: 'NSE' },
          { symbol: 'EQUITAS', exchange: 'NSE' },
          { symbol: 'EQUITASBNK', exchange: 'NSE' },
          { symbol: 'ERIS', exchange: 'NSE' },
          { symbol: 'ESCORTS', exchange: 'NSE' },
          { symbol: 'EVERESTIND', exchange: 'NSE' },
          { symbol: 'EXIDEIND', exchange: 'NSE' },
          { symbol: 'FDC', exchange: 'NSE' },
          { symbol: 'FEDERALBNK', exchange: 'NSE' },
          { symbol: 'FIEMIND', exchange: 'NSE' },
          { symbol: 'FINPIPE', exchange: 'NSE' },
          { symbol: 'FORTIS', exchange: 'NSE' },
          { symbol: 'FSL', exchange: 'NSE' },
          { symbol: 'GAIL', exchange: 'NSE' },
          { symbol: 'GALAXYSURF', exchange: 'NSE' },
          { symbol: 'GESHIP', exchange: 'NSE' },
          { symbol: 'GICRE', exchange: 'NSE' },
          { symbol: 'GLENMARK', exchange: 'NSE' },
          { symbol: 'GMRINFRA', exchange: 'NSE' },
          { symbol: 'GODFRIGPH', exchange: 'NSE' },
          { symbol: 'GODREJAGRO', exchange: 'NSE' },
          { symbol: 'GODREJCP', exchange: 'NSE' },
          { symbol: 'GODREJIND', exchange: 'NSE' },
          { symbol: 'GODREJPROP', exchange: 'NSE' },
          { symbol: 'GRANULES', exchange: 'NSE' },
          { symbol: 'GRAPHITE', exchange: 'NSE' },
          { symbol: 'GREAVESCOT', exchange: 'NSE' },
          { symbol: 'GRINDWELL', exchange: 'NSE' },
          { symbol: 'GSKCONS', exchange: 'NSE' },
          { symbol: 'GSFC', exchange: 'NSE' },
          { symbol: 'GUJGASLTD', exchange: 'NSE' },
          { symbol: 'GUJALKALI', exchange: 'NSE' },
          { symbol: 'HCLTECH', exchange: 'NSE' },
          { symbol: 'HDFC', exchange: 'NSE' },
          { symbol: 'HDFCAMC', exchange: 'NSE' },
          { symbol: 'HDFCBANK', exchange: 'NSE' },
          { symbol: 'HDFCLIFE', exchange: 'NSE' },
          { symbol: 'HEROMOTOCO', exchange: 'NSE' },
          { symbol: 'HINDALCO', exchange: 'NSE' },
          { symbol: 'HINDCOPPER', exchange: 'NSE' },
          { symbol: 'HINDPETRO', exchange: 'NSE' },
          { symbol: 'HINDUNILVR', exchange: 'NSE' },
          { symbol: 'HINDZINC', exchange: 'NSE' },
          { symbol: 'HIKAL', exchange: 'NSE' },
          { symbol: 'IBREALEST', exchange: 'NSE' },
          { symbol: 'IBULHSGFIN', exchange: 'NSE' },
          { symbol: 'ICICIBANK', exchange: 'NSE' },
          { symbol: 'ICICIGI', exchange: 'NSE' },
          { symbol: 'ICICIPRULI', exchange: 'NSE' },
          { symbol: 'IDEA', exchange: 'NSE' },
          { symbol: 'IDFC', exchange: 'NSE' },
          { symbol: 'IDFCFIRSTB', exchange: 'NSE' },
          { symbol: 'IEX', exchange: 'NSE' },
          { symbol: 'IFCI', exchange: 'NSE' },
          { symbol: 'IGL', exchange: 'NSE' },
          { symbol: 'IIFL', exchange: 'NSE' },
          { symbol: 'IIFLWAM', exchange: 'NSE' },
          { symbol: 'IIFLSEC', exchange: 'NSE' },
          { symbol: 'INDIAMART', exchange: 'NSE' },
          { symbol: 'INDIANB', exchange: 'NSE' },
          { symbol: 'INDIGO', exchange: 'NSE' },
          { symbol: 'INDUSINDBK', exchange: 'NSE' },
          { symbol: 'INDUSTOWER', exchange: 'NSE' },
          { symbol: 'INTELLECT', exchange: 'NSE' },
          { symbol: 'INFY', exchange: 'NSE' },
          { symbol: 'INGERRAND', exchange: 'NSE' },
          { symbol: 'INOXLEISUR', exchange: 'NSE' },
          { symbol: 'IOCL', exchange: 'NSE' },
          { symbol: 'IOC', exchange: 'NSE' },
          { symbol: 'IPCALAB', exchange: 'NSE' },
          { symbol: 'IRB', exchange: 'NSE' },
          { symbol: 'IRCON', exchange: 'NSE' },
          { symbol: 'ITC', exchange: 'NSE' },
          { symbol: 'ITDC', exchange: 'NSE' },
          { symbol: 'JBCHEPHARM', exchange: 'NSE' },
          { symbol: 'JINDALSAW', exchange: 'NSE' },
          { symbol: 'JINDALSTEL', exchange: 'NSE' },
          { symbol: 'JKCEMENT', exchange: 'NSE' },
          { symbol: 'JKLAKSHMI', exchange: 'NSE' },
          { symbol: 'JKPAPER', exchange: 'NSE' },
          { symbol: 'JSL', exchange: 'NSE' },
          { symbol: 'JSWENERGY', exchange: 'NSE' },
          { symbol: 'JSWHL', exchange: 'NSE' },
          { symbol: 'JSWSTEEL', exchange: 'NSE' },
          { symbol: 'JUBILANT', exchange: 'NSE' },
          { symbol: 'JUBLFOOD', exchange: 'NSE' },
          { symbol: 'JUBLPHARMA', exchange: 'NSE' },
          { symbol: 'JYOTHYLAB', exchange: 'NSE' },
          { symbol: 'KALYANKJIL', exchange: 'NSE' },
          { symbol: 'KARURVYSYA', exchange: 'NSE' },
          { symbol: 'KEC', exchange: 'NSE' },
          { symbol: 'KIIT', exchange: 'NSE' },
          { symbol: 'KOTAKBANK', exchange: 'NSE' },
          { symbol: 'KPITTECH', exchange: 'NSE' },
          { symbol: 'KPRMILL', exchange: 'NSE' },
          { symbol: 'KSCL', exchange: 'NSE' },
          { symbol: 'KSB', exchange: 'NSE' },
          { symbol: 'L&TFH', exchange: 'NSE' },
          { symbol: 'LALPATHLAB', exchange: 'NSE' },
          { symbol: 'LAXMIMACH', exchange: 'NSE' },
          { symbol: 'LICHSGFIN', exchange: 'NSE' },
          { symbol: 'LT', exchange: 'NSE' },
          { symbol: 'LTIM', exchange: 'NSE' },
          { symbol: 'LTI', exchange: 'NSE' },
          { symbol: 'LUPIN', exchange: 'NSE' },
          { symbol: 'M&M', exchange: 'NSE' },
          { symbol: 'M&MFIN', exchange: 'NSE' },
          { symbol: 'MADHAVBAJ', exchange: 'NSE' },
          { symbol: 'MADHUCON', exchange: 'NSE' },
          { symbol: 'MAHINDCIE', exchange: 'NSE' },
          { symbol: 'MAHSEAMLES', exchange: 'NSE' },
          { symbol: 'MAHLIFE', exchange: 'NSE' },
          { symbol: 'MASTEK', exchange: 'NSE' },
          { symbol: 'MCX', exchange: 'NSE' },
          { symbol: 'MEGH', exchange: 'NSE' },
          { symbol: 'METROPOLIS', exchange: 'NSE' },
          { symbol: 'MFSL', exchange: 'NSE' },
          { symbol: 'MGL', exchange: 'NSE' },
          { symbol: 'MHRIL', exchange: 'NSE' },
          { symbol: 'MINDACORP', exchange: 'NSE' },
          { symbol: 'MINDTREE', exchange: 'NSE' },
          { symbol: 'MOTHERSON', exchange: 'NSE' },
          { symbol: 'MPHASIS', exchange: 'NSE' },
          { symbol: 'MRF', exchange: 'NSE' },
          { symbol: 'MUTHOOTFIN', exchange: 'NSE' },
          { symbol: 'NAM-INDIA', exchange: 'NSE' },
          { symbol: 'NATIONALUM', exchange: 'NSE' },
          { symbol: 'NAUKRI', exchange: 'NSE' },
          { symbol: 'NAVINFLUOR', exchange: 'NSE' },
          { symbol: 'NCC', exchange: 'NSE' },
          { symbol: 'NESTLEIND', exchange: 'NSE' },
          { symbol: 'NETWORK18', exchange: 'NSE' },
          { symbol: 'NHPC', exchange: 'NSE' },
          { symbol: 'NIACL', exchange: 'NSE' },
          { symbol: 'NLCINDIA', exchange: 'NSE' },
          { symbol: 'NMDC', exchange: 'NSE' },
          { symbol: 'NTPC', exchange: 'NSE' },
          { symbol: 'NUVOCO', exchange: 'NSE' },
          { symbol: 'OBEROIRLTY', exchange: 'NSE' },
          { symbol: 'OFSS', exchange: 'NSE' },
          { symbol: 'ONGC', exchange: 'NSE' },
          { symbol: 'ORIENTELEC', exchange: 'NSE' },
          { symbol: 'PAGEIND', exchange: 'NSE' },
          { symbol: 'PANACEABIO', exchange: 'NSE' },
          { symbol: 'PVRINOX', exchange: 'NSE' },
          { symbol: 'PEL', exchange: 'NSE' },
          { symbol: 'PETRONET', exchange: 'NSE' },
          { symbol: 'PFC', exchange: 'NSE' },
          { symbol: 'PGHH', exchange: 'NSE' },
          { symbol: 'PHOENIXLTD', exchange: 'NSE' },
          { symbol: 'PIDILITIND', exchange: 'NSE' },
          { symbol: 'PNB', exchange: 'NSE' },
          { symbol: 'POLYPLEX', exchange: 'NSE' },
          { symbol: 'PNCINFRA', exchange: 'NSE' },
          { symbol: 'POWERGRID', exchange: 'NSE' },
          { symbol: 'PRABHATIND', exchange: 'NSE' },
          { symbol: 'PRSMJOHNSN', exchange: 'NSE' },
          { symbol: 'PTC', exchange: 'NSE' },
          { symbol: 'PVR', exchange: 'NSE' },
          { symbol: 'QUINTESS', exchange: 'NSE' },
          { symbol: 'RALLIS', exchange: 'NSE' },
          { symbol: 'RAMCOCEM', exchange: 'NSE' },
          { symbol: 'RBLBANK', exchange: 'NSE' },
          { symbol: 'RCF', exchange: 'NSE' },
          { symbol: 'RECLTD', exchange: 'NSE' },
          { symbol: 'RELIANCE', exchange: 'NSE' },
          { symbol: 'RENUKA', exchange: 'NSE' },
          { symbol: 'REVATHI', exchange: 'NSE' },
          { symbol: 'RITES', exchange: 'NSE' },
          { symbol: 'RNAM', exchange: 'NSE' },
          { symbol: 'ROCKASIAC', exchange: 'NSE' },
          { symbol: 'ROLTA', exchange: 'NSE' },
          { symbol: 'RSYSTEMS', exchange: 'NSE' },
          { symbol: 'RUCHI', exchange: 'NSE' },
          { symbol: 'SAIL', exchange: 'NSE' },
          { symbol: 'SAKTHISOFT', exchange: 'NSE' },
          { symbol: 'SAREGAMA', exchange: 'NSE' },
          { symbol: 'SASTASUNDR', exchange: 'NSE' },
          { symbol: 'SBICARD', exchange: 'NSE' },
          { symbol: 'SBILIFE', exchange: 'NSE' },
          { symbol: 'SBIN', exchange: 'NSE' },
          { symbol: 'SCHAEFFLER', exchange: 'NSE' },
          { symbol: 'SCHNEIDER', exchange: 'NSE' },
          { symbol: 'SEQUENT', exchange: 'NSE' },
          { symbol: 'SHARDACROP', exchange: 'NSE' },
          { symbol: 'SHOPERSTOP', exchange: 'NSE' },
          { symbol: 'SHREECEM', exchange: 'NSE' },
          { symbol: 'SHRIRAM', exchange: 'NSE' },
          { symbol: 'SHRIRAMFIN', exchange: 'NSE' },
          { symbol: 'SIEMENS', exchange: 'NSE' },
          { symbol: 'SIS', exchange: 'NSE' },
          { symbol: 'SOLARINDS', exchange: 'NSE' },
          { symbol: 'SONATSOFTW', exchange: 'NSE' },
          { symbol: 'SOUTHWEST', exchange: 'NSE' },
          { symbol: 'SPARC', exchange: 'NSE' },
          { symbol: 'SREERAM', exchange: 'NSE' },
          { symbol: 'SRF', exchange: 'NSE' },
          { symbol: 'SRTRANSFIN', exchange: 'NSE' },
          { symbol: 'STAR', exchange: 'NSE' },
          { symbol: 'STLTECH', exchange: 'NSE' },
          { symbol: 'SUNPHARMA', exchange: 'NSE' },
          { symbol: 'SUNTV', exchange: 'NSE' },
          { symbol: 'SUPRAJIT', exchange: 'NSE' },
          { symbol: 'SUZLON', exchange: 'NSE' },
          { symbol: 'SWANENERGY', exchange: 'NSE' },
          { symbol: 'SYNGENE', exchange: 'NSE' },
          { symbol: 'TANLA', exchange: 'NSE' },
          { symbol: 'TATACHEM', exchange: 'NSE' },
          { symbol: 'TATACONSUM', exchange: 'NSE' },
          { symbol: 'TATAMOTORS', exchange: 'NSE' },
          { symbol: 'TATAMTRDVR', exchange: 'NSE' },
          { symbol: 'TATAPOWER', exchange: 'NSE' },
          { symbol: 'TATASTEEL', exchange: 'NSE' },
          { symbol: 'TCS', exchange: 'NSE' },
          { symbol: 'TECHM', exchange: 'NSE' },
          { symbol: 'TEJASNET', exchange: 'NSE' },
          { symbol: 'TIMKEN', exchange: 'NSE' },
          { symbol: 'TITAN', exchange: 'NSE' },
          { symbol: 'TORNTPHARM', exchange: 'NSE' },
          { symbol: 'TORNTPOWER', exchange: 'NSE' },
          { symbol: 'TRENT', exchange: 'NSE' },
          { symbol: 'TRIDENT', exchange: 'NSE' },
          { symbol: 'TRITURBINE', exchange: 'NSE' },
          { symbol: 'TTKPRESTIG', exchange: 'NSE' },
          { symbol: 'TV18BRDCST', exchange: 'NSE' },
          { symbol: 'TVSMOTOR', exchange: 'NSE' },
          { symbol: 'UBL', exchange: 'NSE' },
          { symbol: 'UCOBANK', exchange: 'NSE' },
          { symbol: 'UJJIVAN', exchange: 'NSE' },
          { symbol: 'ULTRACEMCO', exchange: 'NSE' },
          { symbol: 'UNIONBANK', exchange: 'NSE' },
          { symbol: 'UPL', exchange: 'NSE' },
          { symbol: 'VADILALIND', exchange: 'NSE' },
          { symbol: 'VARROC', exchange: 'NSE' },
          { symbol: 'VENKEYS', exchange: 'NSE' },
          { symbol: 'VESUVIUS', exchange: 'NSE' },
          { symbol: 'VOLTAS', exchange: 'NSE' },
          { symbol: 'WELCORP', exchange: 'NSE' },
          { symbol: 'WELSPUN', exchange: 'NSE' },
          { symbol: 'WESTLIFE', exchange: 'NSE' },
          { symbol: 'WIPRO', exchange: 'NSE' },
          { symbol: 'WOCKPHARMA', exchange: 'NSE' },
          { symbol: 'WSTCSTPAPR', exchange: 'NSE' },
          { symbol: 'YESBANK', exchange: 'NSE' },
          { symbol: 'ZFCVINDIA', exchange: 'NSE' },
          { symbol: 'ZEEL', exchange: 'NSE' },
          { symbol: 'ZYDUSLIFE', exchange: 'NSE' },
          { symbol: 'ZYDUSWELL', exchange: 'NSE' },
        ];
        
        nifty500Additional.forEach((stock, i) => {
          const price = 50 + Math.random() * 1500;
          const change = (Math.random() - 0.4) * 40;
          const changePercent = (change / price) * 100;
          const isBullish = changePercent > 1.5;
          const isNearATH = Math.random() > 0.85;
          const marketCap = i < 150 ? 'MID_CAP' : 'SMALL_CAP';
          
          stocks.push({
            symbol: stock.symbol,
            name: `${stock.symbol} Limited`,
            price,
            change,
            changePercent,
            volume: Math.floor(Math.random() * 15000000),
            index: 'NIFTY500',
            marketCap,
            exchange: stock.exchange,
            bullish: isBullish,
            nearATH: isNearATH,
            high52Week: price * (1 + Math.random() * 0.1),
          });
        });

        return stocks;
      };

      if (!cachedStocks || Date.now() - stocksCacheTime > 5 * 60 * 1000) {
        cachedStocks = generateStocks();
        stocksCacheTime = Date.now();
      }

      const allStocks = cachedStocks;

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
  handler: async (request, h) => {
    try {
      const { symbol: rawSymbol } = request.params;
      const symbol = normalizeSymbol(rawSymbol);
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Fetch user from database to get Angel One credentials
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const userHolding = await findUserHolding(dbUser.id, symbol);
      const portfolioLtp =
        userHolding && Number(userHolding.currentPrice) > 0
          ? Number(userHolding.currentPrice)
          : undefined;

      const formatDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      };
      const normalizeCandles = (candles: any[] = []) =>
        candles
          .filter((candle) => candle && candle.timestamp && Number.isFinite(Number(candle.close)))
          .map((candle) => ({
            timestamp: String(candle.timestamp).split('T')[0],
            open: Number(candle.open),
            high: Number(candle.high),
            low: Number(candle.low),
            close: Number(candle.close),
            volume: Number(candle.volume ?? 0),
          }));

      let liveQuote = cachedStocks?.find((stock) => stock.symbol === symbol.toUpperCase());
      const profile = await stockProfileService.getBaseProfile(symbol.toUpperCase());
      const now = new Date();
      const dailyStart = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      const weeklyStart = new Date(now.getTime() - 730 * 24 * 60 * 60 * 1000);
      const monthlyStart = new Date(now.getTime() - 6 * 365 * 24 * 60 * 60 * 1000);
      let liveDaily: any[] = [];
      let liveWeekly: any[] = [];
      let liveMonthly: any[] = [];
      let fetchedLtp: number | undefined;

      try {
        if (!angelService.getJwtToken(user.username)) {
          await angelService.login(
            user.username,
            dbUser.angelClientId,
            dbUser.angelPin,
            dbUser.angelTotpSecret || undefined,
            dbUser.angelApiKey || undefined
          );
        }

        const resolvedInstrument = await instrumentService.resolveInstrument(symbol, 'NSE');
        if (resolvedInstrument) {
          try {
            fetchedLtp = await angelService.getQuoteForSymbol(
              user.username,
              resolvedInstrument.token,
              resolvedInstrument.exchange,
              dbUser.angelApiKey || undefined
            );
          } catch (e: any) {
            console.warn(`Failed to fetch LTP for ${symbol}:`, e.message);
          }
        }

        const results = await Promise.allSettled([
          angelService.getCandles(
            user.username,
            symbol,
            formatDateForCandles(dailyStart),
            formatDateForCandles(now),
            'ONE_DAY',
            dbUser.angelApiKey || undefined
          ),
          angelService.getCandles(
            user.username,
            symbol,
            formatDateForCandles(weeklyStart),
            formatDateForCandles(now),
            'ONE_WEEK',
            dbUser.angelApiKey || undefined
          ),
          angelService.getCandles(
            user.username,
            symbol,
            formatDateForCandles(monthlyStart),
            formatDateForCandles(now),
            'ONE_MONTH',
            dbUser.angelApiKey || undefined
          ),
        ]);

        liveDaily = results[0].status === 'fulfilled' ? normalizeCandles(results[0].value) : [];
        liveWeekly = results[1].status === 'fulfilled' ? normalizeCandles(results[1].value) : [];
        liveMonthly = results[2].status === 'fulfilled' ? normalizeCandles(results[2].value) : [];
      } catch (brokerError) {
        console.error(`⚠️ Live candle fetch failed for ${symbol}, using resilient fallback:`, brokerError);
      }

      const authoritativePrice =
        fetchedLtp !== undefined && fetchedLtp > 0
          ? fetchedLtp
          : portfolioLtp !== undefined
            ? portfolioLtp
            : liveQuote?.price;

      if (authoritativePrice !== undefined && authoritativePrice > 0) {
        liveQuote = { ...(liveQuote ?? {}), price: authoritativePrice };
      }

      const stockData = stockProfileService.buildStockDetail(
        profile,
        liveQuote?.price
          ? {
              price: liveQuote.price,
              changePercent: liveQuote.changePercent,
              volume: liveQuote.volume,
              high52Week: liveQuote.high52Week,
            }
          : undefined,
        {
          '1D': liveDaily,
          '1W': liveWeekly,
          '1M': liveMonthly,
        }
      );

      const holdingView = userHolding
        ? buildHoldingView({
            symbol: normalizeSymbol(userHolding.symbol),
            name: userHolding.name,
            quantity: Number(userHolding.quantity),
            averagePrice: Number(userHolding.averagePrice),
            currentPrice: stockData.price,
            exchange: userHolding.exchange,
            productType: userHolding.productType,
          })
        : null;

      return h
        .response({
          success: true,
          stock: stockData,
          holding: holdingView,
        })
        .code(200);
    } catch (error) {
      console.error('❌ Error in /api/stock:', error);
      return { success: false, message: `Stock fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`, error: 'FETCH_FAILED' };
    }
  }
});

// Portfolio Holdings API endpoint
hapiServer.route({
  method: 'GET',
  path: '/api/portfolio',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const cachedPortfolio = await buildPortfolioFromDb(dbUser.id);
      const latestUpdate = cachedPortfolio.rows[0]?.updatedAt;
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

      if (latestUpdate && latestUpdate > fiveMinutesAgo) {
        return {
          success: true,
          holdings: cachedPortfolio.holdings,
          metrics: cachedPortfolio.metrics,
        };
      }

      const freshPortfolio = await syncPortfolioFromBroker(dbUser);
      return {
        success: true,
        holdings: freshPortfolio.holdings,
        metrics: freshPortfolio.metrics,
      };
    } catch (error) {
      console.error('❌ Error in /api/portfolio:', error);

      try {
        const token = extractBearerToken(request.headers.authorization);
        const user = verifyDashboardToken(token!);
        const dbUser = await User.findOne({ where: { username: user.username } });
        
        if (dbUser) {
          const cachedPortfolio = await buildPortfolioFromDb(dbUser.id);
          if (cachedPortfolio.holdings.length > 0) {
            return {
              success: true,
              holdings: cachedPortfolio.holdings,
              metrics: cachedPortfolio.metrics,
              cached: true,
            };
          }
        }
      } catch (cacheError) {
        console.error('❌ Error fetching cached portfolio:', cacheError);
      }
      
      return { 
        success: false, 
        message: `Portfolio fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error: 'FETCH_FAILED'
      };
    }
  }
});

// Open Positions API endpoint
hapiServer.route({
  method: 'GET',
  path: '/api/positions',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      
      // Fetch user from database to get Angel One credentials
      const dbUser = await User.findOne({ where: { username: user.username } });
      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      // For positions, we'll fetch from Angel One API as they change frequently
      // Login to Angel One if not already logged in
      if (!angelService.getJwtToken(user.username)) {
        await angelService.login(
          user.username,
          dbUser.angelClientId,
          dbUser.angelPin,
          dbUser.angelTotpSecret || undefined,
          dbUser.angelApiKey || undefined
        );
      }

      console.log('📈 Fetching open positions from Angel One...');
      
      // Fetch open positions from Angel One
      const positions = await angelService.getPositions(user.username, dbUser.angelApiKey || undefined);
      
      const processedPositions = positions.map(position => {
        const pnl = position.pnl || 0;
        const pnlPercent = position.pnlPercentage || 0;
        const buyPrice = position.buyPrice || position.avgPrice || 0;
        const currentPrice = position.ltp || 0;
        
        return {
          symbol: position.tradingSymbol || position.symbol || '',
          name: position.companyName || position.tradingSymbol || position.symbol || '',
          quantity: position.netQuantity || position.quantity || 0,
          buyPrice: buyPrice,
          currentPrice: currentPrice,
          pnl: pnl,
          pnlPercent: pnlPercent,
          exchange: position.exchange || 'NSE',
          productType: position.product || 'MIS',
          buyType: position.buyType || 'REGULAR',
          sellType: position.sellType || 'REGULAR'
        };
      });
      
      return {
        success: true,
        positions: processedPositions,
      };
    } catch (error) {
      console.error('❌ Error in /api/positions:', error);
      
      // If Angel One API fails, return empty array with error flag
      return { 
        success: true, // Return success to avoid breaking frontend
        positions: [],
        error: 'API_FAILURE',
        message: 'Failed to fetch positions from Angel One API'
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/bigmoney',
  handler: async (request, h) => {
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
  path: '/api/journal',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const analytics = await buildPortfolioAnalytics(dbUser.id);
      return {
        success: true,
        ...analytics,
      };
    } catch (error) {
      console.error('❌ Error in /api/journal:', error);
      return {
        success: false,
        message: `Journal fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/journal/export',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const csv = await buildJournalCsv(dbUser.id);
      return h
        .response(csv)
        .type('text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="trade-journal-${getIstDateKey()}.csv"`);
    } catch (error) {
      console.error('❌ Error in /api/journal/export:', error);
      return {
        success: false,
        message: `Journal export failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

// Journal Sync Endpoints
hapiServer.route({
  method: 'POST',
  path: '/api/journal/sync',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const result = await journalSyncService.syncJournalFromBroker(dbUser);
      return result;
    } catch (error) {
      console.error('❌ Error in /api/journal/sync:', error);
      return {
        success: false,
        message: `Sync failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/journal/sync-status',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const status = await journalSyncService.getSyncStatus(dbUser.id);
      return {
        success: true,
        ...status,
      };
    } catch (error) {
      console.error('❌ Error in /api/journal/sync-status:', error);
      return {
        success: false,
        message: `Failed to fetch sync status: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

// P&L Analytics Endpoints
hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/yearly',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const yearly = await pnlAnalyticsService.getYearlyPnL(dbUser.id);
      return {
        success: true,
        data: yearly,
      };
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/yearly:', error);
      return {
        success: false,
        message: `Failed to fetch yearly P&L: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/monthly',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const year = request.query.year ? parseInt(request.query.year as string) : new Date().getFullYear();
      const monthly = await pnlAnalyticsService.getMonthlyPnL(dbUser.id, year);
      return {
        success: true,
        year,
        data: monthly,
      };
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/monthly:', error);
      return {
        success: false,
        message: `Failed to fetch monthly P&L: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/metrics',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const year = request.query.year ? parseInt(request.query.year as string) : undefined;
      const month = request.query.month ? parseInt(request.query.month as string) : undefined;
      const metrics = await pnlAnalyticsService.getMetrics(dbUser.id, year, month);
      return {
        success: true,
        data: metrics,
      };
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/metrics:', error);
      return {
        success: false,
        message: `Failed to fetch P&L metrics: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/sector',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const year = request.query.year ? parseInt(request.query.year as string) : undefined;
      const month = request.query.month ? parseInt(request.query.month as string) : undefined;
      const sector = await pnlAnalyticsService.getSectorPnL(dbUser.id, year, month);
      return {
        success: true,
        data: sector,
      };
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/sector:', error);
      return {
        success: false,
        message: `Failed to fetch sector P&L: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/trades',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const year = request.query.year ? parseInt(request.query.year as string) : undefined;
      const month = request.query.month ? parseInt(request.query.month as string) : undefined;
      const trades = await pnlAnalyticsService.getTradeDetails(dbUser.id, year, month);
      return {
        success: true,
        data: trades,
      };
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/trades:', error);
      return {
        success: false,
        message: `Failed to fetch trade details: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/analytics/pnl/export',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const year = request.query.year ? parseInt(request.query.year as string) : undefined;
      const month = request.query.month ? parseInt(request.query.month as string) : undefined;
      const csv = await pnlAnalyticsService.exportToCSV(dbUser.id, year, month);

      return h
        .response(csv)
        .type('text/csv; charset=utf-8')
        .header(
          'Content-Disposition',
          `attachment; filename="pnl-report-${year || 'all'}-${month || 'all'}-${getIstDateKey()}.csv"`
        );
    } catch (error) {
      console.error('❌ Error in /api/analytics/pnl/export:', error);
      return {
        success: false,
        message: `Failed to export P&L report: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

// Auto-Sell Rules Endpoints
hapiServer.route({
  method: 'POST',
  path: '/api/auto-sell/rules',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const payload = request.payload as any;
      const rule = await autoSellMonitorService.createRule(
        dbUser,
        payload.symbol,
        payload.name,
        payload.quantity,
        payload.currentPrice,
        payload.stopLoss,
        payload.target
      );

      return {
        success: true,
        data: rule,
        message: 'Auto-sell rule created successfully',
      };
    } catch (error) {
      console.error('❌ Error in POST /api/auto-sell/rules:', error);
      return {
        success: false,
        message: `Failed to create auto-sell rule: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/auto-sell/rules',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const onlyActive = (request.query.active as string) === 'true';
      const rules = await autoSellMonitorService.getRulesForUser(dbUser.id, onlyActive);

      return {
        success: true,
        data: rules,
        count: rules.length,
      };
    } catch (error) {
      console.error('❌ Error in GET /api/auto-sell/rules:', error);
      return {
        success: false,
        message: `Failed to fetch auto-sell rules: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'PUT',
  path: '/api/auto-sell/rules/{ruleId}',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const ruleId = (request.params as any).ruleId;
      const payload = request.payload as any;

      const updated = await autoSellMonitorService.updateRule(ruleId, payload);

      if (!updated) {
        return h.response({ success: false, message: 'Rule not found' }).code(404);
      }

      return {
        success: true,
        data: updated,
        message: 'Auto-sell rule updated successfully',
      };
    } catch (error) {
      console.error('❌ Error in PUT /api/auto-sell/rules/{ruleId}:', error);
      return {
        success: false,
        message: `Failed to update auto-sell rule: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'DELETE',
  path: '/api/auto-sell/rules/{ruleId}',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const ruleId = (request.params as any).ruleId;
      const deleted = await autoSellMonitorService.deleteRule(ruleId);

      if (!deleted) {
        return h.response({ success: false, message: 'Rule not found' }).code(404);
      }

      return {
        success: true,
        message: 'Auto-sell rule deleted successfully',
      };
    } catch (error) {
      console.error('❌ Error in DELETE /api/auto-sell/rules/{ruleId}:', error);
      return {
        success: false,
        message: `Failed to delete auto-sell rule: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/portfolio/analytics',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const analytics = await buildPortfolioAnalytics(dbUser.id);
      const portfolio = await buildPortfolioFromDb(dbUser.id);

      return {
        success: true,
        summary: analytics.summary,
        realisedCurve: analytics.realisedCurve,
        unrealisedCurve: analytics.unrealisedCurve,
        metrics: portfolio.metrics,
      };
    } catch (error) {
      console.error('❌ Error in /api/portfolio/analytics:', error);
      return {
        success: false,
        message: `Portfolio analytics failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/alerts/ath',
  handler: async (_request, _h) => {
    try {
      const universe = (cachedStocks ?? []).filter((stock) => stock.price >= stock.high52Week * 0.995 || stock.nearATH);
      const ranked = universe
        .sort((a, b) => {
          const aDistance = a.high52Week - a.price;
          const bDistance = b.high52Week - b.price;
          return aDistance - bDistance;
        })
        .slice(0, 20)
        .map((stock) => ({
          symbol: stock.symbol,
          name: stock.name,
          price: stock.price,
          high52Week: stock.high52Week,
          distancePercent: Number((((stock.price - stock.high52Week) / stock.high52Week) * 100).toFixed(2)),
          exchange: stock.exchange,
          bullish: stock.bullish,
          index: stock.index,
        }));

      return {
        success: true,
        alerts: ranked,
      };
    } catch (error) {
      console.error('❌ Error in /api/alerts/ath:', error);
      return {
        success: false,
        message: `ATH alerts failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/market-news',
  handler: async () => {
    try {
      const items = await newsService.getLatest();
      return {
        success: true,
        items,
        market: 'India',
        lastUpdatedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error('❌ Error in /api/market-news:', error);
      return {
        success: false,
        message: `Market news fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/market-scout',
  handler: async () => {
    try {
      const scout = await marketScoutService.getScoutSummary();
      return {
        success: true,
        ...scout,
      };
    } catch (error) {
      console.error('❌ Error in /api/market-scout:', error);
      return {
        success: false,
        message: `Market scout fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/global-macro',
  handler: async () => {
    try {
      const snapshot = await globalMacroService.getSnapshot();
      return {
        success: true,
        ...snapshot,
      };
    } catch (error) {
      console.error('❌ Error in /api/global-macro:', error);
      return {
        success: false,
        message: `Global macro fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/recommendations',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const [portfolio, journal, macro] = await Promise.all([
        buildPortfolioFromDb(dbUser.id),
        buildPortfolioAnalytics(dbUser.id),
        globalMacroService.getSnapshot(),
      ]);

      const investorPlaybooks = [
        {
          title: 'Buffett Lens',
          focus: 'Concentrate on businesses you can hold through noise.',
          action:
            portfolio.metrics.totalPnLPercent > 0
              ? 'Keep adding only to holdings where conviction is business-led, not price-led.'
              : 'Do not average down weak businesses just because they are cheaper.',
        },
        {
          title: 'Druckenmiller Lens',
          focus: 'Press only when price action and macro are aligned.',
          action:
            macro.regime === 'RISK_ON'
              ? 'Allow more aggression in leaders only when the market and your book are both working.'
              : 'Stay selective and preserve cash until the tape and macro backdrop improve together.',
        },
        {
          title: 'Minervini Lens',
          focus: 'Own strength, cut weakness fast.',
          action:
            journal.summary.autoSellRate > 50
              ? 'Your process already respects exits; improve entries so fewer names need forced exits.'
              : 'Tighten your sell discipline so laggards stop consuming mental and financial capital.',
        },
        {
          title: 'Dalio Lens',
          focus: 'Balance exposures across different macro outcomes.',
          action:
            macro.regime === 'DEFENSIVE'
              ? 'Bias toward lower-beta sectors, cash, and resilient earnings until cross-asset pressure cools.'
              : 'Pair cyclicals with exporters or defensives so one macro shock does not dominate your book.',
        },
      ];

      const buildSuggestions = [
        {
          title: 'Position Sizing Engine',
          reason: 'Size by volatility and conviction instead of gut feel.',
          impact: 'Keeps one bad idea from dominating the book.',
        },
        {
          title: 'Sector Exposure Heatmap',
          reason: 'A fund manager watches hidden concentration, not just ticker count.',
          impact: 'Prevents accidental overexposure to themes like banks, PSU, or IT.',
        },
        {
          title: 'Earnings and Event Risk Calendar',
          reason: 'Big gaps often come from scheduled catalysts, not random noise.',
          impact: 'Lets you reduce size before binary events.',
        },
        {
          title: 'Benchmark Attribution',
          reason: 'You need to know whether your alpha is real or just market beta.',
          impact: 'Separates stock-picking skill from index drift.',
        },
        {
          title: 'Playbook Scorecards',
          reason: 'Track which setup types actually make money for you.',
          impact: 'Turns trading style into measurable edge.',
        },
      ];

      return {
        success: true,
        snapshot: {
          portfolio: portfolio.metrics,
          journal: journal.summary,
          macroRegime: macro.regime,
        },
        investorPlaybooks,
        buildSuggestions,
        macroImplications: macro.implications,
      };
    } catch (error) {
      console.error('❌ Error in /api/recommendations:', error);
      return {
        success: false,
        message: `Recommendations fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/project-report/pdf',
  handler: async (_request, h) => {
    try {
      const pdf = projectReportService.buildPdf();
      return h.response(pdf)
        .type('application/pdf')
        .header('Content-Disposition', 'attachment; filename="trade-gate-build-summary.pdf"');
    } catch (error) {
      console.error('❌ Error in /api/project-report/pdf:', error);
      return {
        success: false,
        message: `Project report generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/api/automation/runs',
  handler: async (request, h) => {
    try {
      const token = extractBearerToken(request.headers.authorization);
      const user = verifyDashboardToken(token!);
      const dbUser = await User.findOne({ where: { username: user.username } });

      if (!dbUser) {
        return h.response({ success: false, message: 'User not found' }).code(404);
      }

      const runs = await AutoSellRunModel.findAll({
        where: { userId: dbUser.id },
        order: [['executedAt', 'DESC']],
        limit: 30,
      });

      return {
        success: true,
        runs: runs.map((run) => ({
          id: run.id,
          symbol: run.symbol,
          tradeDate: run.tradeDate,
          stage: run.stage,
          status: run.status,
          triggerPrice: run.triggerPrice,
          yesterdayLow: run.yesterdayLow,
          closePrice: run.closePrice,
          quantity: run.quantity,
          orderId: run.orderId,
          message: run.message,
          executedAt: run.executedAt,
        })),
      };
    } catch (error) {
      console.error('❌ Error in /api/automation/runs:', error);
      return {
        success: false,
        message: `Automation runs fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
});

// AI/ML Service Endpoints

hapiServer.route({
  method: 'POST',
  path: '/api/ai/sentiment',
  handler: async (request, h) => {
    try {
      const { text } = request.payload as { text: string };
      
      if (!text) {
        return h.response({
          success: false,
          message: 'Text is required'
        }).code(400);
      }

      const sentiment = await sentimentAnalysisService.analyzeSentiment(text);

      return {
        success: true,
        sentiment
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/sentiment:', error);
      return h.response({
        success: false,
        message: `Sentiment analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/sentiment/news',
  handler: async (request, h) => {
    try {
      const { symbol, newsItems } = request.payload as { 
        symbol: string;
        newsItems: Array<{ title: string; description: string; source: string; timestamp: string }>;
      };
      
      if (!symbol || !newsItems) {
        return h.response({
          success: false,
          message: 'Symbol and newsItems are required'
        }).code(400);
      }

      const sentiment = await sentimentAnalysisService.getSymbolSentiment(symbol, newsItems);

      return {
        success: true,
        sentiment
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/sentiment/news:', error);
      return h.response({
        success: false,
        message: `News sentiment analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/prediction/price',
  handler: async (request, h) => {
    try {
      const { symbol, historicalData, timeframe } = request.payload as {
        symbol: string;
        historicalData: Array<{
          timestamp: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        timeframe?: string;
      };
      
      if (!symbol || !historicalData) {
        return h.response({
          success: false,
          message: 'Symbol and historicalData are required'
        }).code(400);
      }

      const prediction = await pricePredictionService.predictPrice(
        symbol,
        historicalData,
        timeframe || '1D'
      );

      return {
        success: true,
        prediction
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/prediction/price:', error);
      return h.response({
        success: false,
        message: `Price prediction failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/prediction/multi-timeframe',
  handler: async (request, h) => {
    try {
      const { symbol, dailyData, weeklyData, monthlyData } = request.payload as {
        symbol: string;
        dailyData: Array<{
          timestamp: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        weeklyData: Array<{
          timestamp: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        monthlyData: Array<{
          timestamp: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
      };
      
      if (!symbol || !dailyData || !weeklyData || !monthlyData) {
        return h.response({
          success: false,
          message: 'Symbol and all timeframe data are required'
        }).code(400);
      }

      const predictions = await pricePredictionService.generateMultiTimeframePredictions(
        symbol,
        dailyData,
        weeklyData,
        monthlyData
      );

      return {
        success: true,
        predictions
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/prediction/multi-timeframe:', error);
      return h.response({
        success: false,
        message: `Multi-timeframe prediction failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/patterns',
  handler: async (request, h) => {
    try {
      const { symbol, priceData } = request.payload as {
        symbol: string;
        priceData: Array<{
          timestamp: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
      };
      
      if (!symbol || !priceData) {
        return h.response({
          success: false,
          message: 'Symbol and priceData are required'
        }).code(400);
      }

      const patterns = await patternRecognitionService.detectAllPatterns(symbol, priceData);

      return {
        success: true,
        patterns
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/patterns:', error);
      return h.response({
        success: false,
        message: `Pattern detection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/risk/portfolio',
  handler: async (request, h) => {
    try {
      const { holdings, marketData, userRiskTolerance } = request.payload as {
        holdings: Array<{
          symbol: string;
          quantity: number;
          avgPrice: number;
          currentPrice: number;
          investment: number;
          currentValue: number;
          pnl: number;
          pnlPercent: number;
        }>;
        marketData: Map<string, {
          symbol: string;
          price: number;
          volatility: number;
          beta: number;
          volume: number;
          sector: string;
        }>;
        userRiskTolerance?: 'conservative' | 'moderate' | 'aggressive';
      };
      
      if (!holdings || !marketData) {
        return h.response({
          success: false,
          message: 'Holdings and marketData are required'
        }).code(400);
      }

      // Convert marketData object to Map for the service
      const marketDataMap = new Map(Object.entries(marketData));

      const riskAssessment = await riskAssessmentService.assessPortfolioRisk(
        holdings,
        marketDataMap,
        userRiskTolerance || 'moderate'
      );

      return {
        success: true,
        riskAssessment: {
          ...riskAssessment,
          stopLossLevels: Object.fromEntries(riskAssessment.stopLossLevels),
          positionSizeRecommendations: Object.fromEntries(riskAssessment.positionSizeRecommendations)
        }
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/risk/portfolio:', error);
      return h.response({
        success: false,
        message: `Portfolio risk assessment failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/risk/position',
  handler: async (request, h) => {
    try {
      const { holding, marketData, userRiskTolerance } = request.payload as {
        holding: {
          symbol: string;
          quantity: number;
          avgPrice: number;
          currentPrice: number;
          investment: number;
          currentValue: number;
          pnl: number;
          pnlPercent: number;
        };
        marketData: {
          symbol: string;
          price: number;
          volatility: number;
          beta: number;
          volume: number;
          sector: string;
        };
        userRiskTolerance?: 'conservative' | 'moderate' | 'aggressive';
      };
      
      if (!holding || !marketData) {
        return h.response({
          success: false,
          message: 'Holding and marketData are required'
        }).code(400);
      }

      const riskAssessment = await riskAssessmentService.assessPositionRisk(
        holding,
        marketData,
        userRiskTolerance || 'moderate'
      );

      return {
        success: true,
        riskAssessment
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/risk/position:', error);
      return h.response({
        success: false,
        message: `Position risk assessment failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/risk/var',
  handler: async (request, h) => {
    try {
      const { holdings, marketData, confidenceLevel, timeHorizon } = request.payload as {
        holdings: Array<{
          symbol: string;
          quantity: number;
          avgPrice: number;
          currentPrice: number;
          investment: number;
          currentValue: number;
          pnl: number;
          pnlPercent: number;
        }>;
        marketData: Map<string, {
          symbol: string;
          price: number;
          volatility: number;
          beta: number;
          volume: number;
          sector: string;
        }>;
        confidenceLevel?: number;
        timeHorizon?: number;
      };
      
      if (!holdings || !marketData) {
        return h.response({
          success: false,
          message: 'Holdings and marketData are required'
        }).code(400);
      }

      // Convert marketData object to Map for the service
      const marketDataMap = new Map(Object.entries(marketData));

      const varResult = await riskAssessmentService.calculateVaR(
        holdings,
        marketDataMap,
        confidenceLevel || 0.95,
        timeHorizon || 1
      );

      return {
        success: true,
        varResult
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/risk/var:', error);
      return h.response({
        success: false,
        message: `VaR calculation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/recommendations',
  handler: async (request, h) => {
    try {
      const { userProfile, marketData, portfolioHoldings, limit } = request.payload as {
        userProfile: {
          userId: string;
          riskTolerance: 'conservative' | 'moderate' | 'aggressive';
          investmentHorizon: 'short' | 'medium' | 'long';
          preferredSectors: string[];
          tradingStyle: 'day' | 'swing' | 'position' | 'investor';
          averagePositionSize: number;
          winRate: number;
          totalTrades: number;
        };
        marketData: Array<{
          symbol: string;
          name: string;
          price: number;
          change: number;
          changePercent: number;
          volume: number;
          marketCap: string;
          sector: string;
          pe: number;
          pb: number;
          dividendYield: number;
          volatility: number;
          beta: number;
          rsi: number;
          macd: number;
          trend: 'uptrend' | 'downtrend' | 'sideways';
        }>;
        portfolioHoldings?: string[];
        limit?: number;
      };
      
      if (!userProfile || !marketData) {
        return h.response({
          success: false,
          message: 'UserProfile and marketData are required'
        }).code(400);
      }

      const recommendations = await recommendationEngineService.generateRecommendations(
        userProfile,
        marketData,
        portfolioHoldings || [],
        limit || 10
      );

      return {
        success: true,
        recommendations
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/recommendations:', error);
      return h.response({
        success: false,
        message: `Recommendation generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
    }
  }
});

hapiServer.route({
  method: 'POST',
  path: '/api/ai/recommendations/update-profile',
  handler: async (request, h) => {
    try {
      const { userId, recentTrades } = request.payload as {
        userId: string;
        recentTrades: Array<{
          symbol: string;
          profitLoss: number;
          holdingPeriod: number;
          sector: string;
        }>;
      };
      
      if (!userId || !recentTrades) {
        return h.response({
          success: false,
          message: 'UserId and recentTrades are required'
        }).code(400);
      }

      const updatedProfile = await recommendationEngineService.updateUserProfile(
        userId,
        recentTrades
      );

      return {
        success: true,
        profile: updatedProfile
      };
    } catch (error) {
      console.error('❌ Error in /api/ai/recommendations/update-profile:', error);
      return h.response({
        success: false,
        message: `Profile update failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }).code(500);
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

    // Note: Angel One login is now done per-user based on their credentials
    // No automatic login at startup

    await hapiServer.start();
    console.log(`🚀 Server running on ${hapiServer.info.uri}`);

    scheduleAutomationLoops();
    autoSellMonitorService.startMonitoring();

    if (!isDashboardAuthConfigured()) {
      console.warn('⚠️ Dashboard auth is not fully configured. Set DASHBOARD_USERNAME, DASHBOARD_PASSWORD or DASHBOARD_PASSWORD_HASH, and JWT_SECRET.');
    }
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

const scheduleAutomationLoops = () => {
  const executedBySlot = new Set<string>();

  console.log('📅 Scheduled auto-sell scans for 3:00 PM IST and 3:35 PM IST (Mon-Fri)');

  setInterval(() => {
    const now = new Date();
    const istTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const hours = istTime.getHours();
    const minutes = istTime.getMinutes();
    const day = istTime.getDay();

    if (day < 1 || day > 5) {
      return;
    }

    const dateKey = getIstDateKey(istTime);
    const slots = [
      { hours: 15, minutes: 0, key: `${dateKey}:PRE_CLOSE_SCAN`, stage: 'PRE_CLOSE_SCAN' as const },
      { hours: 15, minutes: 35, key: `${dateKey}:CLOSE_CONFIRMATION`, stage: 'CLOSE_CONFIRMATION' as const },
    ];

    for (const slot of slots) {
      if (hours === slot.hours && minutes === slot.minutes && !executedBySlot.has(slot.key)) {
        executedBySlot.add(slot.key);
        void autoSellService.evaluateAllUsers(slot.stage);
      }
    }

    if (executedBySlot.size > 10) {
      for (const key of Array.from(executedBySlot)) {
        if (!key.startsWith(dateKey)) {
          executedBySlot.delete(key);
        }
      }
    }
  }, 15000);

  setInterval(() => {
    void newsService.refresh().catch((error) => {
      console.error('❌ Scheduled market news refresh failed:', error);
    });
  }, 15 * 60 * 1000);
};
