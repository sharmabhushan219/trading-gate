import axios, { AxiosHeaders } from 'axios'

export const apiBaseUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const authTokenStorageKey = 'trade-gate-auth-token'
export const authExpiredEvent = 'trade-gate-auth-expired'

export const api = axios.create({
  baseURL: apiBaseUrl || undefined
})

export const getStoredAuthToken = () => localStorage.getItem(authTokenStorageKey)

export const setStoredAuthToken = (token: string) => {
  localStorage.setItem(authTokenStorageKey, token)
}

export const clearStoredAuthToken = () => {
  localStorage.removeItem(authTokenStorageKey)
}

const notifyAuthExpired = () => {
  window.dispatchEvent(new Event(authExpiredEvent))
}

api.interceptors.request.use((config) => {
  const token = getStoredAuthToken()
  if (token) {
    const headers = AxiosHeaders.from(config.headers)
    headers.set('Authorization', `Bearer ${token}`)
    config.headers = headers
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      clearStoredAuthToken()
      notifyAuthExpired()
    }

    return Promise.reject(error)
  }
)

export interface RuleResult {
  passed: boolean
  message: string
}

export interface AuthUser {
  username: string
}

export interface LoginResponse {
  success: boolean
  token: string
  expiresIn: string
  user: AuthUser
}

export interface SessionResponse {
  authenticated: true
  user: AuthUser
}

export type RuleName = 'trend' | 'rsi' | 'macd' | 'resistance' | 'breakout'

export interface DirectionalFeatureVector {
  trendStrength: number
  rsiStrength: number
  macdStrength: number
  levelPressure: number
  breakoutStrength: number
  volatilityCompression: number
  rangeExpansion: number
  volumeSpike: number
  candleBodyStrength: number
}

export interface PredictionLearning {
  sampleSize: number
  winRate: number | null
  influencePercent: number
  status: 'COLD_START' | 'LEARNING' | 'ADAPTED'
}

export interface PredictionResult {
  bias: 'LONG' | 'SHORT' | null
  sharpMoveProbability: number
  directionConfidence: number
  readiness: 'LOW' | 'BUILDING' | 'HIGH'
  summary: string
  reasons: string[]
  learning: PredictionLearning
  features: {
    long: DirectionalFeatureVector
    short: DirectionalFeatureVector
  }
}

export interface GateResponse {
  status: 'LOCKED' | 'READY' | 'OPEN'
  direction: 'LONG' | 'SHORT' | null
  rules?: {
    trend: RuleResult
    rsi: RuleResult
    macd: RuleResult
    resistance: RuleResult
    breakout: RuleResult
  }
  resistance: number | null
  support: number | null
  entryPrice: number | null
  stopLoss: number | null
  target: number | null
  prediction: PredictionResult
  enabledRules?: RuleName[]
  success?: boolean
  message?: string
  error?: string
  currentPrice: number | null
}

export interface TradeRequest {
  direction: 'LONG' | 'SHORT'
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

export const fetchGateStatus = async (selectedRules?: RuleName[]): Promise<GateResponse> => {
  const params = selectedRules?.length ? { rules: selectedRules.join(',') } : undefined
  const response = await api.get('/api/gate', { params })
  return response.data
}

export const loginToDashboard = async (username: string, password: string): Promise<LoginResponse> => {
  const response = await api.post('/api/auth/login', { username, password })
  return response.data
}

export const fetchSession = async (): Promise<SessionResponse> => {
  const response = await api.get('/api/auth/session')
  return response.data
}

export const fetchBigMoney = async () => {
  const response = await api.get('/api/bigmoney');
  return response.data;
};

export const fetchPortfolio = async () => {
  const response = await api.get('/api/portfolio');
  return response.data;
};

export const fetchPositions = async () => {
  const response = await api.get('/api/positions');
  return response.data;
};

export const fetchTrades = async () => {
  const response = await api.get('/api/trades')
  return response.data
}

export const closeTrade = async (tradeId: string) => {
  const response = await api.post(`/api/trades/${tradeId}/close`)
  return response.data
}

export const buyStock = async (symbol: string, quantity: number, price: number) => {
  const response = await api.post('/api/trade/buy', { symbol, quantity, price })
  return response.data
}

export const sellStock = async (symbol: string, quantity: number, price: number) => {
  const response = await api.post('/api/trade/sell', { symbol, quantity, price })
  return response.data
}

// Hot stocks API functions
export const fetchHotStocks = async (): Promise<Stock[]> => {
  const response = await api.get('/api/hotstocks')
  return response.data
}

export const addHotStock = async (stock: Stock): Promise<{ success: boolean; stock?: Stock; message?: string }> => {
  const response = await api.post('/api/hotstocks', stock)
  return response.data
}

export const removeHotStock = async (symbol: string): Promise<{ success: boolean; message?: string }> => {
  const response = await api.delete(`/api/hotstocks/${symbol}`)
  return response.data
}

export const clearAllHotStocks = async (): Promise<{ success: boolean; message?: string }> => {
  const response = await api.delete('/api/hotstocks')
  return response.data
}

export const placeTrade = async (payload: TradeRequest) => {
  const response = await api.post('/api/trade', payload)
  return response.data
}

export const fetchChartData = async (timeframe: string = '15M') => {
  const response = await api.get(`/api/chart?timeframe=${timeframe}`)
  return response.data
}

export interface Stock {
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
}

export interface PatternStock {
  symbol: string;
  name: string;
  pattern: 'DOUBLE_BOTTOM' | 'TRIPLE_BOTTOM';
  strength: 'STRONG' | 'MODERATE' | 'WEAK';
  currentPrice: number;
}

export interface Pagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export interface WatchlistResponse {
  stocks: Stock[];
  pagination: Pagination;
  topPerformers: {
    LARGE_CAP: Stock[];
    MID_CAP: Stock[];
    SMALL_CAP: Stock[];
  };
  patterns: PatternStock[];
  athStocks: Stock[];
}

export const fetchWatchlist = async (index?: string, page: number = 1, limit: number = 50): Promise<WatchlistResponse> => {
  const params: any = {};
  if (index) params.index = index;
  params.page = page;
  params.limit = limit;
  const response = await api.get('/api/watchlist', { params })
  return response.data
}

export interface PortfolioAnalyticsSummary {
  realisedPnL: number
  tradeCount: number
  winRate: number
  averageWin: number
  averageLoss: number
  expectancy: number
  autoSellRate: number
  currentUnrealisedPnL: number
  currentNetPnL: number
}

export interface PerformancePoint {
  date: string
  value: number
}

export interface PortfolioAnalyticsResponse {
  success: boolean
  summary: PortfolioAnalyticsSummary
  realisedCurve: PerformancePoint[]
  unrealisedCurve: PerformancePoint[]
  metrics: {
    totalInvestment: number
    currentValue: number
    totalPnL: number
    totalPnLPercent: number
    holdingsCount: number
    realisedPnL: number
    netPnL: number
    standing: 'PROFIT' | 'LOSS' | 'BREAKEVEN'
  }
}

export interface JournalEntry {
  id: string
  symbol: string
  name: string
  quantity: number
  averagePrice: number
  exitPrice: number
  realisedPnL: number
  realisedPnLPercent: number
  reason: string
  source: 'AUTO' | 'MANUAL'
  soldAt: string
  exchange: string
  productType: string
}

export interface JournalAnalyticsResponse {
  success: boolean
  summary: PortfolioAnalyticsSummary
  reasons: Array<{ reason: string; count: number; pnl: number }>
  byDay: Array<{ day: string; count: number; pnl: number }>
  realisedCurve: PerformancePoint[]
  unrealisedCurve: PerformancePoint[]
  entries: JournalEntry[]
}

export interface AthAlert {
  symbol: string
  name: string
  price: number
  high52Week: number
  distancePercent: number
  exchange: string
  bullish: boolean
  index: string
}

export interface MarketNewsItem {
  id: string
  headline: string
  summary: string
  link: string
  source: string
  category: string
  impact: 'HIGH' | 'MEDIUM' | 'LOW'
  publishedAt: string
}

export interface AutomationRun {
  id: string
  symbol: string
  tradeDate: string
  stage: 'PRE_CLOSE_SCAN' | 'CLOSE_CONFIRMATION'
  status: 'ARMED' | 'SKIPPED' | 'EXECUTED' | 'FAILED' | 'ALREADY_EXITED'
  triggerPrice: number | null
  yesterdayLow: number | null
  closePrice: number | null
  quantity: number
  orderId: string | null
  message: string | null
  executedAt: string
}

export const fetchPortfolioAnalytics = async (): Promise<PortfolioAnalyticsResponse> => {
  const response = await api.get('/api/portfolio/analytics')
  return response.data
}

export const fetchJournalAnalytics = async (): Promise<JournalAnalyticsResponse> => {
  const response = await api.get('/api/journal')
  return response.data
}

export const downloadJournalExport = async (): Promise<Blob> => {
  const response = await api.get('/api/journal/export', {
    responseType: 'blob',
  })
  return response.data
}

export const fetchAthAlerts = async (): Promise<{ success: boolean; alerts: AthAlert[] }> => {
  const response = await api.get('/api/alerts/ath')
  return response.data
}

export const fetchMarketNews = async (): Promise<{ success: boolean; message?: string; items: MarketNewsItem[]; market: string; lastUpdatedAt: string }> => {
  const response = await api.get('/api/market-news')
  return response.data
}

export const fetchAutomationRuns = async (): Promise<{ success: boolean; runs: AutomationRun[] }> => {
  const response = await api.get('/api/automation/runs')
  return response.data
}

export interface GlobalMacroSignal {
  id: string
  label: string
  category: 'equity' | 'volatility' | 'rates' | 'fx' | 'commodity'
  indiaImpact: string
  value: number
  previousValue: number
  change: number
  changePercent: number
  asOf: string
  tone: string
}

export interface GlobalMacroResponse {
  success: boolean
  message?: string
  regime: 'DEFENSIVE' | 'BALANCED' | 'RISK_ON'
  lastUpdatedAt: string
  signals: GlobalMacroSignal[]
  implications: string[]
}

export interface RecommendationsResponse {
  success: boolean
  message?: string
  snapshot: {
    portfolio: PortfolioAnalyticsResponse['metrics']
    journal: PortfolioAnalyticsSummary
    macroRegime: 'DEFENSIVE' | 'BALANCED' | 'RISK_ON'
  }
  investorPlaybooks: Array<{
    title: string
    focus: string
    action: string
  }>
  buildSuggestions: Array<{
    title: string
    reason: string
    impact: string
  }>
  macroImplications: string[]
}

export const fetchGlobalMacro = async (): Promise<GlobalMacroResponse> => {
  const response = await api.get('/api/global-macro')
  return response.data
}

export const fetchRecommendations = async (): Promise<RecommendationsResponse> => {
  const response = await api.get('/api/recommendations')
  return response.data
}

export interface ScoutStock {
  symbol: string
  name: string
  exchange: 'NSE'
  index: 'NIFTY50' | 'NIFTY100' | 'NIFTY500'
  sector: string
  price: number
  changePercent: number
  high52Week: number
  marketCapBn: number
  pe: number
  roe: number
  debtToEquity: number
  salesGrowth: number
  profitGrowth: number
  dividendYield: number
  momentumScore: number
  fundamentalScore: number
  valuationScore: number
}

export interface MarketScoutResponse {
  success: boolean
  message?: string
  generatedAt: string
  notes: string[]
  categories: {
    bestFundamentals: ScoutStock[]
    bestMomentum: ScoutStock[]
    bestPeOver500Bn: ScoutStock[]
  }
}

export const fetchMarketScout = async (): Promise<MarketScoutResponse> => {
  const response = await api.get('/api/market-scout')
  return response.data
}

export const downloadProjectReportPdf = async (): Promise<Blob> => {
  const response = await api.get('/api/project-report/pdf', {
    responseType: 'blob',
  })
  return response.data
}

// Journal Sync Functions
export interface SyncResult {
  success: boolean
  created: number
  updated: number
  skipped: number
  failed: number
  message: string
  lastSyncAt: string
  details: {
    symbol: string
    orderId: string
    action: 'CREATED' | 'UPDATED' | 'SKIPPED' | 'FAILED'
    reason?: string
  }[]
}

export interface SyncStatus {
  success: boolean
  lastSyncAt: string | null
  syncedCount: number
}

export const syncJournalFromBroker = async (): Promise<SyncResult> => {
  const response = await api.post('/api/journal/sync')
  return response.data
}

export const getJournalSyncStatus = async (): Promise<SyncStatus> => {
  const response = await api.get('/api/journal/sync-status')
  return response.data
}

// P&L Analytics Functions
export interface MonthlyPnL {
  year: number
  month: number
  monthName: string
  realisedPnL: number
  realisedPnLPercent: number
  unrealisedPnL: number
  totalPnL: number
  tradesCount: number
  winCount: number
  winRate: number
}

export interface YearlyPnL {
  year: number
  realisedPnL: number
  realisedPnLPercent: number
  unrealisedPnL: number
  totalPnL: number
  tradesCount: number
  winCount: number
  winRate: number
}

export interface SectorPnL {
  sector: string
  realisedPnL: number
  unrealisedPnL: number
  totalPnL: number
  tradesCount: number
  winCount: number
  winRate: number
}

export interface PnLMetrics {
  totalRealisedPnL: number
  totalUnrealisedPnL: number
  totalPnL: number
  totalTrades: number
  winTrades: number
  lossTrades: number
  winRate: number
  averagePnLPerTrade: number
  averageWin: number
  averageLoss: number
  profitFactor: number
  bestTrade: number
  worstTrade: number
}

export interface TradeDetail {
  symbol: string
  name: string
  quantity: number
  averagePrice: number
  exitPrice: number
  realisedPnL: number
  realisedPnLPercent: number
  reason: string
  source: string
  soldAt: string
}

export const getYearlyPnL = async (): Promise<{ success: boolean; data: YearlyPnL[] }> => {
  const response = await api.get('/api/analytics/pnl/yearly')
  return response.data
}

export const getMonthlyPnL = async (year: number): Promise<{ success: boolean; year: number; data: MonthlyPnL[] }> => {
  const response = await api.get('/api/analytics/pnl/monthly', { params: { year } })
  return response.data
}

export const getPnLMetrics = async (
  year?: number,
  month?: number
): Promise<{ success: boolean; data: PnLMetrics }> => {
  const response = await api.get('/api/analytics/pnl/metrics', { params: { year, month } })
  return response.data
}

export const getSectorPnL = async (
  year?: number,
  month?: number
): Promise<{ success: boolean; data: SectorPnL[] }> => {
  const response = await api.get('/api/analytics/pnl/sector', { params: { year, month } })
  return response.data
}

export const getTradeDetails = async (
  year?: number,
  month?: number
): Promise<{ success: boolean; data: TradeDetail[] }> => {
  const response = await api.get('/api/analytics/pnl/trades', { params: { year, month } })
  return response.data
}

export const exportPnLReport = async (year?: number, month?: number): Promise<Blob> => {
  const response = await api.get('/api/analytics/pnl/export', {
    params: { year, month },
    responseType: 'blob',
  })
  return response.data
}

// Auto-Sell Rules Functions
export interface PositionAutoSellRule {
  id: string
  userId: string
  symbol: string
  name: string
  quantity: number
  currentPrice: number
  stopLoss: number
  target: number
  enabled: boolean
  triggered: boolean
  triggerReason: string | null
  orderId: string | null
  executedPrice: number | null
  executedAt: string | null
  createdAt: string
  updatedAt: string
}

export const createAutoSellRule = async (
  symbol: string,
  name: string,
  quantity: number,
  currentPrice: number,
  stopLoss: number,
  target: number
): Promise<{ success: boolean; data: PositionAutoSellRule; message: string }> => {
  const response = await api.post('/api/auto-sell/rules', {
    symbol,
    name,
    quantity,
    currentPrice,
    stopLoss,
    target,
  })
  return response.data
}

export const getAutoSellRules = async (
  onlyActive?: boolean
): Promise<{ success: boolean; data: PositionAutoSellRule[]; count: number }> => {
  const response = await api.get('/api/auto-sell/rules', {
    params: { active: onlyActive ? 'true' : undefined },
  })
  return response.data
}

export const updateAutoSellRule = async (
  ruleId: string,
  updates: {
    stopLoss?: number
    target?: number
    enabled?: boolean
    quantity?: number
  }
): Promise<{ success: boolean; data: PositionAutoSellRule; message: string }> => {
  const response = await api.put(`/api/auto-sell/rules/${ruleId}`, updates)
  return response.data
}

export const deleteAutoSellRule = async (
  ruleId: string
): Promise<{ success: boolean; message: string }> => {
  const response = await api.delete(`/api/auto-sell/rules/${ruleId}`)
  return response.data
}
