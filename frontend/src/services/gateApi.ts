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

export const fetchChartData = async () => {
  const response = await api.get('/api/chart')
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
