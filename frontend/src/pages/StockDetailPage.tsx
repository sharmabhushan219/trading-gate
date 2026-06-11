import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { useNavigate, useParams } from 'react-router-dom'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import LogoutIcon from '@mui/icons-material/Logout'
import ShowChartIcon from '@mui/icons-material/ShowChart'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart'
import PsychologyIcon from '@mui/icons-material/Psychology'
import { useAuth } from '../auth/AuthProvider'
import { api, buyStock, sellStock } from '../services/gateApi'
import { safeToFixed, safeToLocaleString } from '../utils/formatters'
import StockDetailChart, { type ChartBundle } from '../components/Charts/StockDetailChart'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

interface PatternInfo {
  type: string
  strength: 'Strong' | 'Moderate' | 'Weak'
  description: string
}

interface FundamentalInfo {
  marketCap: number
  pe: number
  pb: number
  dividendYield: number
  roe: number
  debtEquity: number
  eps: number
  description: string
  sector: string
  industry: string
  salesGrowth: number
  profitGrowth: number
}

interface StockDetail {
  symbol: string
  name: string
  price: number
  change: number
  changePercent: number
  volume: number
  marketCap: string
  exchange: string
  bullish: boolean
  nearATH: boolean
  high52Week: number
  index: string
  sector: string
  industry: string
  dailyData: ChartBundle['candles']
  weeklyData: ChartBundle['candles']
  monthlyData: ChartBundle['candles']
  timeframes: Record<'1D' | '1W' | '1M', ChartBundle>
  rsi: number
  macd: number
  ema20: number
  support: number
  resistance: number
  patterns: PatternInfo[]
  fundamental: FundamentalInfo
}

interface HoldingContext {
  symbol: string
  name: string
  quantity: number
  avgPrice: number
  currentPrice: number
  investment: number
  currentValue: number
  pnl: number
  pnlPercent: number
  exchange: string
}

interface StockDetailResponse {
  success: boolean
  stock: StockDetail
  holding?: HoldingContext | null
  message?: string
}

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(125,211,252,0.16), transparent 24%), radial-gradient(circle at top right, rgba(34,197,94,0.12), transparent 26%), linear-gradient(180deg, #07111b 0%, #0b1623 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

function TabPanel({ children, value, index, ...other }: TabPanelProps) {
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index ? <Box sx={{ pt: 3 }}>{children}</Box> : null}
    </div>
  )
}

const labelTone = (value: number) => (value >= 0 ? '#34d399' : '#f87171')

const StockDetailPage = () => {
  const navigate = useNavigate()
  const { symbol } = useParams<{ symbol: string }>()
  const { logout } = useAuth()
  const queryClient = useQueryClient()
  const [tabValue, setTabValue] = useState(0)
  const [timeframe, setTimeframe] = useState<'1D' | '1W' | '1M'>('1D')
  const [quantity, setQuantity] = useState(1)

  const stockQuery = useQuery<StockDetailResponse>({
    queryKey: ['stock-detail', symbol],
    queryFn: async () => {
      const response = await api.get(`/api/stock/${symbol}`)
      return response.data
    },
    enabled: Boolean(symbol),
  })

  const stock = stockQuery.data?.stock
  const holding = stockQuery.data?.holding

  // AI Insights Queries
  const pricePredictionQuery = useQuery({
    queryKey: ['ai-prediction', symbol, timeframe],
    queryFn: async () => {
      try {
        const historicalData = stock?.timeframes[timeframe]?.candles || []
        const response = await api.post('/api/ai/prediction/price', {
          symbol,
          historicalData,
          timeframe
        })
        return response.data
      } catch (error) {
        console.error('AI price prediction error:', error)
        return { success: false, prediction: null }
      }
    },
    enabled: Boolean(symbol && stock),
    retry: false,
  })

  const patternRecognitionQuery = useQuery({
    queryKey: ['ai-patterns', symbol],
    queryFn: async () => {
      try {
        const priceData = stock?.dailyData || []
        const response = await api.post('/api/ai/patterns', {
          symbol,
          priceData
        })
        return response.data
      } catch (error) {
        console.error('AI pattern recognition error:', error)
        return { success: false, patterns: null }
      }
    },
    enabled: Boolean(symbol && stock),
    retry: false,
  })

  const buyMutation = useMutation({
    mutationFn: () => buyStock(symbol!, quantity, stock?.price || 0),
    onSuccess: () => {
      alert('Buy order placed successfully!')
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
      queryClient.invalidateQueries({ queryKey: ['positions'] })
    },
    onError: (error) => {
      alert(`Failed to place buy order: ${error instanceof Error ? error.message : 'Unknown error'}`)
    },
  })

  const sellMutation = useMutation({
    mutationFn: () => sellStock(symbol!, quantity, stock?.price || 0),
    onSuccess: () => {
      alert('Sell order placed successfully!')
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
      queryClient.invalidateQueries({ queryKey: ['positions'] })
    },
    onError: (error) => {
      alert(`Failed to place sell order: ${error instanceof Error ? error.message : 'Unknown error'}`)
    },
  })

  if (stockQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (stockQuery.error || !stockQuery.data?.success || !stock) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/allstocks')}>
            Back to All Stocks
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout}>
            Logout
          </Button>
        </Box>
        <Alert severity="error">
          {stockQuery.data?.message || `Failed to load stock details${stockQuery.error instanceof Error ? `: ${stockQuery.error.message}` : '.'}`}
        </Alert>
      </Box>
    )
  }

  const bundle = stock.timeframes[timeframe]
  const latestCandle = bundle.candles[bundle.candles.length - 1]
  const previousCandle = bundle.candles[bundle.candles.length - 2] ?? latestCandle
  const openCloseSpread = latestCandle ? latestCandle.close - latestCandle.open : 0
  const progressToHigh = stock.high52Week > 0 ? (stock.price / stock.high52Week) * 100 : 0

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate('/allstocks')}
            sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}
          >
            Back to All Stocks
          </Button>
        </Box>
        <Button
          variant="outlined"
          startIcon={<LogoutIcon />}
          onClick={logout}
          sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}
        >
          Logout
        </Button>
      </Box>

      <Paper sx={{ ...panelSx, mb: 3, overflow: 'hidden' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.6fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="overline" sx={{ color: '#7dd3fc', letterSpacing: '0.18em', fontWeight: 700 }}>
              INDIAN EQUITY WORKSTATION
            </Typography>
            <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em', mb: 0.8 }}>
              {stock.symbol}
            </Typography>
            <Typography variant="h6" color="text.secondary" sx={{ mb: 2.2 }}>
              {stock.name}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 2, flexWrap: 'wrap', mb: 2 }}>
              <Typography variant="h2" fontWeight={900} sx={{ letterSpacing: '-0.05em' }}>
                ₹{safeToLocaleString(stock.price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Typography>
              <Box sx={{ pb: 0.6 }}>
                <Typography variant="h6" fontWeight={800} color={labelTone(stock.change)}>
                  {stock.change >= 0 ? '+' : ''}₹{safeToFixed(stock.change)}
                </Typography>
                <Typography variant="body1" color={labelTone(stock.changePercent)}>
                  {stock.changePercent >= 0 ? '+' : ''}
                  {safeToFixed(stock.changePercent)}%
                </Typography>
              </Box>
            </Box>
            {holding ? (
              <Box
                sx={{
                  mb: 2,
                  p: 1.5,
                  borderRadius: 3,
                  border: '1px solid rgba(34,197,94,0.2)',
                  background: 'rgba(34,197,94,0.08)',
                  display: 'flex',
                  gap: 2,
                  flexWrap: 'wrap',
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  Your holding: <strong>{holding.quantity}</strong> @ avg ₹{safeToFixed(holding.avgPrice)}
                </Typography>
                <Typography variant="body2" color={labelTone(holding.pnl)}>
                  P&L: {holding.pnl >= 0 ? '+' : ''}₹{safeToFixed(holding.pnl)} ({safeToFixed(holding.pnlPercent)}%)
                </Typography>
              </Box>
            ) : null}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip label={stock.index} sx={{ bgcolor: 'rgba(125,211,252,0.14)', color: '#bae6fd' }} />
              <Chip label={stock.marketCap.replace('_', ' ')} sx={{ bgcolor: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }} />
              <Chip label={stock.sector} sx={{ bgcolor: 'rgba(34,197,94,0.14)', color: '#bbf7d0' }} />
              {stock.nearATH ? <Chip label="Near 52W High" sx={{ bgcolor: 'rgba(250,204,21,0.16)', color: '#fde68a' }} /> : null}
            </Box>
          </Box>

          <Box
            sx={{
              p: 2.2,
              borderRadius: 3,
              border: '1px solid rgba(148,163,184,0.12)',
              background: 'rgba(15,23,42,0.5)',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 1.5,
            }}
          >
            {[
              { label: '52W high', value: `₹${safeToFixed(stock.high52Week)}` },
              { label: 'Distance to high', value: `${safeToFixed(100 - progressToHigh)}%` },
              { label: 'Volume', value: safeToLocaleString(stock.volume) },
              { label: 'Industry', value: stock.industry },
            ].map((item) => (
              <Box key={item.label}>
                <Typography variant="caption" color="text.secondary">
                  {item.label}
                </Typography>
                <Typography variant="body1" fontWeight={700} sx={{ mt: 0.35 }}>
                  {item.value}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Paper>

      <Paper sx={{ ...panelSx, mb: 3, p: 0 }}>
        <Tabs
          value={tabValue}
          onChange={(_event, value) => setTabValue(value)}
          variant="scrollable"
          sx={{
            px: 2,
            borderBottom: '1px solid rgba(148,163,184,0.1)',
            '& .MuiTab-root': {
              minHeight: 58,
              fontWeight: 700,
            },
          }}
        >
          <Tab label="Chart Desk" />
          <Tab label="Technical Read" />
          <Tab label="Business Lens" />
          <Tab label="AI Insights" icon={<PsychologyIcon />} />
        </Tabs>

        <Box sx={{ px: { xs: 2, md: 3 }, pb: 3 }}>
          <TabPanel value={tabValue} index={0}>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              {(['1D', '1W', '1M'] as const).map((option) => (
                <Button
                  key={option}
                  variant={timeframe === option ? 'contained' : 'outlined'}
                  onClick={() => setTimeframe(option)}
                  sx={{
                    minWidth: 72,
                    color: timeframe === option ? '#07111b' : '#cbd5e1',
                    bgcolor: timeframe === option ? '#7dd3fc' : 'transparent',
                    borderColor: 'rgba(125,211,252,0.24)',
                    '&:hover': {
                      borderColor: 'rgba(125,211,252,0.42)',
                      bgcolor: timeframe === option ? '#7dd3fc' : 'rgba(125,211,252,0.08)',
                    },
                  }}
                >
                  {option}
                </Button>
              ))}
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.55fr 1fr' }, gap: 3 }}>
              <StockDetailChart symbol={stock.symbol} timeframeLabel={timeframe} bundle={bundle} />

              <Paper sx={panelSx}>
                <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
                  Tape Summary
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                  {[
                    { label: 'Open', value: `₹${safeToFixed(latestCandle?.open)}` },
                    { label: 'High', value: `₹${safeToFixed(latestCandle?.high)}` },
                    { label: 'Low', value: `₹${safeToFixed(latestCandle?.low)}` },
                    { label: 'Prev close', value: `₹${safeToFixed(previousCandle?.close)}` },
                    { label: 'Body move', value: `${openCloseSpread >= 0 ? '+' : ''}₹${safeToFixed(openCloseSpread)}` },
                    { label: 'EMA20 gap', value: `${stock.price >= stock.ema20 ? '+' : ''}${safeToFixed(stock.price - stock.ema20)}` },
                  ].map((metric) => (
                    <Box
                      key={metric.label}
                      sx={{
                        p: 1.6,
                        borderRadius: 3,
                        border: '1px solid rgba(148,163,184,0.12)',
                        background: 'rgba(15,23,42,0.46)',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {metric.label}
                      </Typography>
                      <Typography variant="body1" fontWeight={700} sx={{ mt: 0.4 }}>
                        {metric.value}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>
            </Box>
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.15fr 1fr' }, gap: 3 }}>
              <Paper sx={panelSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <ShowChartIcon sx={{ color: '#fbbf24' }} />
                  <Typography variant="h6" fontWeight={800}>
                    Technical Scoreboard
                  </Typography>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
                  {[
                    { label: 'RSI (14)', value: safeToFixed(stock.rsi), note: stock.rsi >= 60 ? 'Momentum constructive' : stock.rsi <= 40 ? 'Weak tape' : 'Balanced' },
                    { label: 'MACD', value: safeToFixed(stock.macd), note: stock.macd >= 0 ? 'Above zero line' : 'Below zero line' },
                    { label: 'EMA20', value: `₹${safeToFixed(stock.ema20)}`, note: stock.price >= stock.ema20 ? 'Price above EMA20' : 'Price below EMA20' },
                    { label: 'Support', value: `₹${safeToFixed(stock.support)}`, note: 'Recent defensive zone' },
                    { label: 'Resistance', value: `₹${safeToFixed(stock.resistance)}`, note: 'Recent supply zone' },
                    { label: '52W posture', value: stock.nearATH ? 'Leadership' : 'Developing', note: stock.nearATH ? 'Holding near the yearly high' : 'Needs more expansion to regain leadership' },
                  ].map((indicator) => (
                    <Box
                      key={indicator.label}
                      sx={{
                        p: 1.8,
                        borderRadius: 3,
                        border: '1px solid rgba(148,163,184,0.12)',
                        background: 'rgba(15,23,42,0.46)',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {indicator.label}
                      </Typography>
                      <Typography variant="h6" fontWeight={800} sx={{ mt: 0.35, mb: 0.5 }}>
                        {indicator.value}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {indicator.note}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>

              <Paper sx={panelSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <TrendingUpIcon sx={{ color: '#34d399' }} />
                  <Typography variant="h6" fontWeight={800}>
                    Pattern Context
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  {stock.patterns.map((pattern) => (
                    <Box
                      key={pattern.type}
                      sx={{
                        p: 1.8,
                        borderRadius: 3,
                        border: '1px solid rgba(148,163,184,0.12)',
                        background: 'rgba(15,23,42,0.46)',
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', mb: 0.8 }}>
                        <Typography variant="subtitle1" fontWeight={800}>
                          {pattern.type}
                        </Typography>
                        <Chip
                          label={pattern.strength}
                          size="small"
                          sx={{
                            bgcolor:
                              pattern.strength === 'Strong'
                                ? 'rgba(34,197,94,0.16)'
                                : pattern.strength === 'Moderate'
                                  ? 'rgba(251,191,36,0.16)'
                                  : 'rgba(248,113,113,0.16)',
                            color:
                              pattern.strength === 'Strong'
                                ? '#86efac'
                                : pattern.strength === 'Moderate'
                                  ? '#fde68a'
                                  : '#fca5a5',
                          }}
                        />
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        {pattern.description}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>
            </Box>
          </TabPanel>

          <TabPanel value={tabValue} index={2}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1fr 1.1fr' }, gap: 3 }}>
              <Paper sx={panelSx}>
                <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
                  Key Business Metrics
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.2 }}>
                  {[
                    { label: 'Market cap', value: `₹${safeToLocaleString(stock.fundamental.marketCap / 10000000)} Cr` },
                    { label: 'P/E', value: safeToFixed(stock.fundamental.pe) },
                    { label: 'P/B', value: safeToFixed(stock.fundamental.pb) },
                    { label: 'Dividend yield', value: `${safeToFixed(stock.fundamental.dividendYield)}%` },
                    { label: 'ROE', value: `${safeToFixed(stock.fundamental.roe)}%` },
                    { label: 'Debt / Equity', value: safeToFixed(stock.fundamental.debtEquity) },
                    { label: 'EPS', value: `₹${safeToFixed(stock.fundamental.eps)}` },
                    { label: 'Sales growth', value: `${safeToFixed(stock.fundamental.salesGrowth)}%` },
                    { label: 'Profit growth', value: `${safeToFixed(stock.fundamental.profitGrowth)}%` },
                    { label: 'Sector', value: stock.fundamental.sector },
                    { label: 'Industry', value: stock.fundamental.industry },
                    { label: 'Exchange', value: stock.exchange },
                  ].map((metric) => (
                    <Box
                      key={metric.label}
                      sx={{
                        py: 1.1,
                        borderBottom: '1px solid rgba(148,163,184,0.08)',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {metric.label}
                      </Typography>
                      <Typography variant="body1" fontWeight={700}>
                        {metric.value}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>

              <Paper sx={panelSx}>
                <Typography variant="h6" fontWeight={800} sx={{ mb: 1.2 }}>
                  Company Overview
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.75 }}>
                  {stock.fundamental.description}
                </Typography>
                <Divider sx={{ my: 2, borderColor: 'rgba(148,163,184,0.1)' }} />
                <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1 }}>
                  What this means for you
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {[
                    `The current chart structure is ${stock.price >= stock.ema20 ? 'above' : 'below'} its EMA20, so short-term trend quality is ${stock.price >= stock.ema20 ? 'supportive' : 'under pressure'}.`,
                    stock.fundamental.roe >= 18
                      ? 'ROE is healthy enough to support a quality bias if earnings momentum stays intact.'
                      : 'ROE is not elite yet, so entries should lean more on price confirmation than pure fundamental conviction.',
                    stock.nearATH
                      ? 'Relative strength is notable because leaders usually spend time near highs before stronger breakouts.'
                      : 'The stock still has room to prove leadership, which makes risk control more important on fresh entries.',
                  ].map((line) => (
                    <Typography key={line} variant="body2" color="text.secondary">
                      {line}
                    </Typography>
                  ))}
                </Box>
              </Paper>
            </Box>
          </TabPanel>

          <TabPanel value={tabValue} index={3}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1fr 1fr' }, gap: 3 }}>
              <Paper sx={panelSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <PsychologyIcon sx={{ color: '#7dd3fc' }} />
                  <Typography variant="h6" fontWeight={800}>
                    AI Price Prediction
                  </Typography>
                </Box>
                {pricePredictionQuery.isLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                    <CircularProgress size={24} />
                  </Box>
                ) : pricePredictionQuery.data?.success && pricePredictionQuery.data.prediction ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {[
                      { label: 'Predicted Price', value: `₹${safeToFixed(pricePredictionQuery.data.prediction?.predictedPrice || 0)}` },
                      { label: 'Current Price', value: `₹${safeToFixed(stock.price)}` },
                      { label: 'Trend', value: pricePredictionQuery.data.prediction?.trend?.toUpperCase() || 'N/A' },
                      { label: 'Confidence', value: `${safeToFixed((pricePredictionQuery.data.prediction?.confidence || 0) * 100)}%` },
                      { label: 'Support Level', value: `₹${safeToFixed(pricePredictionQuery.data.prediction?.supportLevel || 0)}` },
                      { label: 'Resistance Level', value: `₹${safeToFixed(pricePredictionQuery.data.prediction?.resistanceLevel || 0)}` },
                    ].map((item) => (
                      <Box
                        key={item.label}
                        sx={{
                          p: 1.6,
                          borderRadius: 3,
                          border: '1px solid rgba(148,163,184,0.12)',
                          background: 'rgba(15,23,42,0.46)',
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">
                          {item.label}
                        </Typography>
                        <Typography variant="body1" fontWeight={700} sx={{ mt: 0.35 }}>
                          {item.value}
                        </Typography>
                      </Box>
                    ))}
                    <Box sx={{ mt: 1, p: 1.5, borderRadius: 2, background: 'rgba(125,211,252,0.08)', border: '1px solid rgba(125,211,252,0.2)' }}>
                      <Typography variant="caption" color="text.secondary">
                        Technical Indicators
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 2, mt: 0.5 }}>
                        <Typography variant="body2">
                          RSI: {safeToFixed(pricePredictionQuery.data.prediction?.technicalIndicators?.rsi || 0)}
                        </Typography>
                        <Typography variant="body2">
                          MACD: {safeToFixed(pricePredictionQuery.data.prediction?.technicalIndicators?.macd || 0)}
                        </Typography>
                        <Typography variant="body2">
                          EMA: {safeToFixed(pricePredictionQuery.data.prediction?.technicalIndicators?.ema || 0)}
                        </Typography>
                      </Box>
                    </Box>
                  </Box>
                ) : (
                  <Alert severity="info">
                    Price prediction not available. Need more historical data.
                  </Alert>
                )}
              </Paper>

              <Paper sx={panelSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <PsychologyIcon sx={{ color: '#34d399' }} />
                  <Typography variant="h6" fontWeight={800}>
                    AI Pattern Recognition
                  </Typography>
                </Box>
                {patternRecognitionQuery.isLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                    <CircularProgress size={24} />
                  </Box>
                ) : patternRecognitionQuery.data?.success && patternRecognitionQuery.data.patterns ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.2)' }}>
                      <Typography variant="caption" color="text.secondary">
                        Overall Sentiment
                      </Typography>
                      <Typography variant="h6" fontWeight={800} sx={{ mt: 0.5 }}>
                        {patternRecognitionQuery.data.patterns.overallSentiment?.toUpperCase() || 'N/A'}
                      </Typography>
                    </Box>

                    {patternRecognitionQuery.data.patterns.strongestPattern && (
                      <Box sx={{ p: 1.5, borderRadius: 2, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)' }}>
                        <Typography variant="caption" color="text.secondary">
                          Strongest Pattern
                      </Typography>
                      <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 0.5 }}>
                        {patternRecognitionQuery.data.patterns.strongestPattern?.name || 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {patternRecognitionQuery.data.patterns.strongestPattern?.description || 'No description'}
                      </Typography>
                      <Typography variant="caption" sx={{ mt: 0.5, color: patternRecognitionQuery.data.patterns.strongestPattern?.type === 'bullish' ? '#86efac' : patternRecognitionQuery.data.patterns.strongestPattern?.type === 'bearish' ? '#fca5a5' : '#cbd5e1' }}>
                        Confidence: {safeToFixed((patternRecognitionQuery.data.patterns.strongestPattern?.confidence || 0) * 100)}%
                      </Typography>
                    </Box>
                    )}

                    <Box>
                      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                        Detected Patterns ({(patternRecognitionQuery.data.patterns.candlestickPatterns?.length || 0) + (patternRecognitionQuery.data.patterns.chartPatterns?.length || 0) + (patternRecognitionQuery.data.patterns.trendPatterns?.length || 0)})
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {(patternRecognitionQuery.data.patterns.candlestickPatterns || []).slice(0, 3).map((pattern: { name: string; description: string }) => (
                          <Box
                            key={pattern.name}
                            sx={{
                              p: 1.2,
                              borderRadius: 2,
                              border: '1px solid rgba(148,163,184,0.12)',
                              background: 'rgba(15,23,42,0.46)',
                            }}
                          >
                            <Typography variant="body2" fontWeight={700}>
                              {pattern.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {pattern.description}
                            </Typography>
                          </Box>
                        ))}
                      </Box>
                    </Box>
                  </Box>
                ) : (
                  <Alert severity="info">
                    Pattern recognition not available. Need more price data.
                  </Alert>
                )}
              </Paper>
            </Box>
          </TabPanel>
        </Box>
      </Paper>

      <Paper sx={panelSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}>
          <Box>
            <Typography variant="h6" fontWeight={800}>
              Trade {stock.symbol}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Order value will use the current displayed price.
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              Quantity
            </Typography>
            <TextField
              type="number"
              value={quantity}
              onChange={(event) => setQuantity(Math.max(1, Number.parseInt(event.target.value || '1', 10) || 1))}
              inputProps={{ min: 1, style: { width: 84 } }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  bgcolor: 'rgba(15,23,42,0.52)',
                  '& fieldset': { borderColor: 'rgba(148,163,184,0.16)' },
                  '&:hover fieldset': { borderColor: 'rgba(125,211,252,0.28)' },
                },
              }}
            />
            <Button
              variant="contained"
              startIcon={<ShoppingCartIcon />}
              onClick={() => buyMutation.mutate()}
              disabled={buyMutation.isPending}
              sx={{
                bgcolor: '#22c55e',
                color: '#07111b',
                '&:hover': { bgcolor: '#4ade80' },
              }}
            >
              {buyMutation.isPending ? 'Buying...' : 'Buy'}
            </Button>
            <Button
              variant="contained"
              onClick={() => sellMutation.mutate()}
              disabled={sellMutation.isPending}
              sx={{
                bgcolor: '#ef4444',
                '&:hover': { bgcolor: '#f87171' },
              }}
            >
              {sellMutation.isPending ? 'Selling...' : 'Sell'}
            </Button>
          </Box>
        </Box>
      </Paper>
    </Box>
  )
}

export default StockDetailPage
