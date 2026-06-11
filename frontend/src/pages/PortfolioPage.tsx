import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import LogoutIcon from '@mui/icons-material/Logout'
import RefreshIcon from '@mui/icons-material/Refresh'
import ArrowOutwardIcon from '@mui/icons-material/ArrowOutward'
import NorthEastIcon from '@mui/icons-material/NorthEast'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import PsychologyIcon from '@mui/icons-material/Psychology'
import ShieldIcon from '@mui/icons-material/Shield'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import PerformanceAreaChart from '../components/Charts/PerformanceAreaChart'
import {
  fetchAthAlerts,
  fetchAutomationRuns,
  fetchMarketNews,
  fetchPortfolio,
  fetchPortfolioAnalytics,
  fetchPositions,
  sellStock,
  api,
  type AthAlert,
  type AutomationRun,
  type MarketNewsItem,
} from '../services/gateApi'
import { safeNumber, safeToFixed, safeToLocaleString } from '../utils/formatters'

interface Holding {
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
  sector: string
  productType?: string
}

interface Position {
  symbol: string
  name: string
  quantity: number
  buyPrice: number
  currentPrice: number
  pnl: number
  pnlPercent: number
  exchange: string
  productType: string
  buyType: string
  sellType: string
}

const shellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(13,148,136,0.18), transparent 32%), radial-gradient(circle at top right, rgba(245,158,11,0.14), transparent 28%), linear-gradient(180deg, #07111b 0%, #091521 100%)',
}

const sectionPaperSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148, 163, 184, 0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.9), rgba(15,23,42,0.7))',
  boxShadow: '0 24px 60px rgba(2, 6, 23, 0.35)',
}

const formatCurrency = (value: number) =>
  `₹${safeToLocaleString(value, { maximumFractionDigits: 2 })}`

const standingColor = (value: number) => (value >= 0 ? '#34d399' : '#f87171')

const MetricCard = ({
  label,
  value,
  tone = '#e2e8f0',
  caption,
}: {
  label: string
  value: string
  tone?: string
  caption?: string
}) => (
  <Card
    sx={{
      height: '100%',
      borderRadius: 3,
      background: 'linear-gradient(180deg, rgba(15,23,42,0.88), rgba(15,23,42,0.58))',
      border: '1px solid rgba(148, 163, 184, 0.12)',
    }}
  >
    <CardContent sx={{ p: 2.25 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {label}
      </Typography>
      <Typography variant="h5" fontWeight={800} color={tone} sx={{ letterSpacing: '-0.03em' }}>
        {value}
      </Typography>
      {caption ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {caption}
        </Typography>
      ) : null}
    </CardContent>
  </Card>
)

const HoldingCard = ({
  holding,
  onView,
  onSell,
}: {
  holding: Holding
  onView: () => void
  onSell: () => void
}) => {
  const pnl = safeNumber(holding.pnl)
  const pnlTone = standingColor(pnl)

  return (
    <Paper
      sx={{
        p: 2.25,
        borderRadius: 3,
        border: '1px solid rgba(148, 163, 184, 0.13)',
        background:
          'linear-gradient(180deg, rgba(15,23,42,0.86), rgba(15,23,42,0.62))',
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.25fr) repeat(5, minmax(0, 0.8fr)) auto' },
          gap: 2,
          alignItems: 'center',
        }}
      >
        <Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 0.75 }}>
            <Typography variant="h6" fontWeight={800}>
              {holding.symbol}
            </Typography>
            <Chip
              size="small"
              label={holding.exchange}
              sx={{ bgcolor: 'rgba(45, 212, 191, 0.14)', color: '#5eead4' }}
            />
            <Chip
              size="small"
              label={pnl >= 0 ? 'In Profit' : 'In Loss'}
              sx={{
                bgcolor: pnl >= 0 ? 'rgba(52,211,153,0.14)' : 'rgba(248,113,113,0.14)',
                color: pnlTone,
              }}
            />
          </Box>
          <Typography variant="body2" color="text.secondary">
            {holding.name}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">
            Qty
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            {holding.quantity}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">
            Avg
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            ₹{safeToFixed(holding.avgPrice)}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">
            LTP
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            ₹{safeToFixed(holding.currentPrice)}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">
            Unrealised
          </Typography>
          <Typography variant="subtitle1" fontWeight={800} color={pnlTone}>
            {formatCurrency(Math.abs(pnl))}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">
            Return
          </Typography>
          <Typography variant="subtitle1" fontWeight={800} color={pnlTone}>
            {pnl >= 0 ? '+' : ''}
            {safeToFixed(holding.pnlPercent)}%
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, justifyContent: { xs: 'stretch', lg: 'flex-end' } }}>
          <Button size="small" onClick={onView} sx={{ color: '#5eead4' }}>
            Details
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={onSell}
            sx={{
              color: '#fda4af',
              borderColor: 'rgba(251,113,133,0.4)',
            }}
          >
            Sell
          </Button>
        </Box>
      </Box>
    </Paper>
  )
}

const PositionCard = ({ position, onView }: { position: Position; onView: () => void }) => {
  const pnl = safeNumber(position.pnl)

  return (
    <Paper
      sx={{
        p: 2.25,
        borderRadius: 3,
        border: '1px solid rgba(148, 163, 184, 0.13)',
        background:
          'linear-gradient(180deg, rgba(15,23,42,0.86), rgba(15,23,42,0.62))',
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.2fr) repeat(5, minmax(0, 0.72fr)) auto' },
          gap: 2,
          alignItems: 'center',
        }}
      >
        <Box>
          <Typography variant="h6" fontWeight={800}>
            {position.symbol}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {position.name}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            Qty
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            {position.quantity}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            Buy
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            ₹{safeToFixed(position.buyPrice)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            LTP
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            ₹{safeToFixed(position.currentPrice)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            P&L
          </Typography>
          <Typography variant="subtitle1" fontWeight={800} color={standingColor(pnl)}>
            {formatCurrency(Math.abs(pnl))}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            Product
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            {position.productType}
          </Typography>
        </Box>
        <Box sx={{ textAlign: { xs: 'left', lg: 'right' } }}>
          <Button size="small" onClick={onView} sx={{ color: '#5eead4' }}>
            Details
          </Button>
        </Box>
      </Box>
    </Paper>
  )
}

const NewsCard = ({ item }: { item: MarketNewsItem }) => (
  <Box
    sx={{
      p: 1.6,
      borderRadius: 2.5,
      border: '1px solid rgba(148,163,184,0.12)',
      background: 'rgba(15,23,42,0.48)',
    }}
  >
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.8 }}>
      <Chip
        size="small"
        label={item.impact}
        sx={{
          bgcolor:
            item.impact === 'HIGH'
              ? 'rgba(248,113,113,0.14)'
              : item.impact === 'MEDIUM'
                ? 'rgba(251,191,36,0.16)'
                : 'rgba(94,234,212,0.12)',
          color:
            item.impact === 'HIGH'
              ? '#fca5a5'
              : item.impact === 'MEDIUM'
                ? '#fcd34d'
                : '#99f6e4',
        }}
      />
      <Typography variant="caption" color="text.secondary">
        {item.source}
      </Typography>
    </Box>
    <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.6 }}>
      {item.headline}
    </Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.1 }}>
      {item.summary || 'Open the source to read the full development.'}
    </Typography>
    <Button
      size="small"
      href={item.link}
      target="_blank"
      rel="noreferrer"
      endIcon={<ArrowOutwardIcon sx={{ fontSize: 15 }} />}
      sx={{ color: '#7dd3fc', px: 0 }}
    >
      Open source
    </Button>
  </Box>
)

const formatRunLabel = (run: AutomationRun) =>
  run.stage === 'PRE_CLOSE_SCAN' ? '3:00 PM scan' : '3:35 PM confirmation'

const PortfolioPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState(0)
  const [sellDialogOpen, setSellDialogOpen] = useState(false)
  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null)
  const [sellQuantity, setSellQuantity] = useState(1)

  const portfolioQuery = useQuery({
    queryKey: ['portfolio'],
    queryFn: fetchPortfolio,
    refetchInterval: 30000,
  })

  const positionsQuery = useQuery({
    queryKey: ['positions'],
    queryFn: fetchPositions,
    refetchInterval: 30000,
  })

  const analyticsQuery = useQuery({
    queryKey: ['portfolio-analytics'],
    queryFn: fetchPortfolioAnalytics,
    refetchInterval: 60000,
  })

  const athAlertsQuery = useQuery({
    queryKey: ['ath-alerts'],
    queryFn: fetchAthAlerts,
    refetchInterval: 120000,
  })

  const newsQuery = useQuery({
    queryKey: ['market-news'],
    queryFn: fetchMarketNews,
    refetchInterval: 15 * 60 * 1000,
  })

  const automationRunsQuery = useQuery({
    queryKey: ['automation-runs'],
    queryFn: fetchAutomationRuns,
    refetchInterval: 60000,
  })

  // AI Risk Assessment Query
  const riskAssessmentQuery = useQuery({
    queryKey: ['ai-risk-assessment'],
    queryFn: async () => {
      try {
        const holdings = portfolioQuery.data?.holdings || []
        if (holdings.length === 0) return null

        // Create mock market data for risk assessment (in production, fetch from API)
        const marketData = new Map()
        holdings.forEach((holding: Holding) => {
          marketData.set(holding.symbol, {
            symbol: holding.symbol,
            price: holding.currentPrice,
            volatility: 0.02, // Mock volatility
            beta: 1.0, // Mock beta
            volume: 1000000, // Mock volume
            sector: holding.sector || 'Unknown'
          })
        })

        const response = await api.post('/api/ai/risk/portfolio', {
          holdings,
          marketData: Object.fromEntries(marketData),
          userRiskTolerance: 'moderate'
        })
        return response.data
      } catch (error) {
        console.error('AI risk assessment error:', error)
        return { success: false, riskAssessment: null }
      }
    },
    enabled: Boolean(portfolioQuery.data?.holdings && portfolioQuery.data.holdings.length > 0),
    refetchInterval: 300000, // 5 minutes
    retry: false,
  })

  const sellMutation = useMutation({
    mutationFn: () => sellStock(selectedHolding!.symbol, sellQuantity, selectedHolding!.currentPrice),
    onSuccess: () => {
      setSellDialogOpen(false)
      setSelectedHolding(null)
      setSellQuantity(1)
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['portfolio'] }),
        queryClient.invalidateQueries({ queryKey: ['positions'] }),
        queryClient.invalidateQueries({ queryKey: ['portfolio-analytics'] }),
        queryClient.invalidateQueries({ queryKey: ['automation-runs'] }),
      ])
    },
  })

  const handleRefresh = () => {
    void Promise.all([
      portfolioQuery.refetch(),
      positionsQuery.refetch(),
      analyticsQuery.refetch(),
      athAlertsQuery.refetch(),
      newsQuery.refetch(),
      automationRunsQuery.refetch(),
    ])
  }

  if (portfolioQuery.isLoading || positionsQuery.isLoading || analyticsQuery.isLoading) {
    return (
      <Box sx={shellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (portfolioQuery.error || positionsQuery.error || analyticsQuery.error) {
    return (
      <Box sx={shellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
        <Alert severity="error" action={
          <Button color="inherit" onClick={() => window.location.reload()}>
            Retry
          </Button>
        }>
          Failed to load the portfolio dashboard. Please try refreshing once the broker connection is stable.
        </Alert>
      </Box>
    )
  }

  const holdings = (portfolioQuery.data?.holdings ?? []) as Holding[]
  const positions = (positionsQuery.data?.positions ?? []) as Position[]
  const metrics = analyticsQuery.data?.metrics ?? portfolioQuery.data?.metrics
  const summary = analyticsQuery.data?.summary
  const athAlerts = (athAlertsQuery.data?.alerts ?? []) as AthAlert[]
  const marketNews = (newsQuery.data?.items ?? []) as MarketNewsItem[]
  const automationRuns = (automationRunsQuery.data?.runs ?? []) as AutomationRun[]

  return (
    <Box sx={shellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography
            variant="overline"
            sx={{ color: '#5eead4', letterSpacing: '0.18em', fontWeight: 700 }}
          >
            INDIA PORTFOLIO OPERATING SYSTEM
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em', mt: 0.5 }}>
            Holdings Command Center
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={() => navigate('/journal')} sx={{ color: '#c4b5fd', borderColor: 'rgba(196,181,253,0.4)' }}>
            Journal Lab
          </Button>
          <Button variant="outlined" onClick={() => navigate('/analytics')} sx={{ color: '#93c5fd', borderColor: 'rgba(147,197,253,0.42)' }}>
            P&L Analytics
          </Button>
          <Button variant="outlined" onClick={() => navigate('/global-pulse')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Global Pulse
          </Button>
          <Button variant="outlined" onClick={() => navigate('/news-desk')} sx={{ color: '#5eead4', borderColor: 'rgba(94,234,212,0.4)' }}>
            News Desk
          </Button>
          <Button variant="outlined" onClick={() => navigate('/market-scout')} sx={{ color: '#93c5fd', borderColor: 'rgba(147,197,253,0.42)' }}>
            Market Scout
          </Button>
          <Button variant="outlined" onClick={() => navigate('/recommendations')} sx={{ color: '#fcd34d', borderColor: 'rgba(252,211,77,0.42)' }}>
            Recommendations
          </Button>
          <Button variant="outlined" onClick={() => navigate('/allstocks')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Market Radar
          </Button>
          <Button variant="outlined" onClick={() => navigate('/hotstocks')} sx={{ color: '#fcd34d', borderColor: 'rgba(252,211,77,0.42)' }}>
            Alertlist
          </Button>
          <Button variant="outlined" startIcon={<ShieldIcon />} onClick={() => navigate('/auto-sell')} sx={{ color: '#fbbf24', borderColor: 'rgba(251,191,36,0.4)' }}>
            Auto-Sell
          </Button>
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={handleRefresh} sx={{ color: '#5eead4', borderColor: 'rgba(94,234,212,0.4)' }}>
            Refresh
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
      </Box>

      <Paper sx={{ ...sectionPaperSx, mb: 3, overflow: 'hidden', position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(120deg, rgba(20,184,166,0.16), transparent 34%), linear-gradient(240deg, rgba(245,158,11,0.14), transparent 36%)',
            pointerEvents: 'none',
          }}
        />
        <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.5fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="h5" fontWeight={900} sx={{ mb: 1 }}>
              {metrics?.standing === 'PROFIT'
                ? 'You are in profit right now'
                : metrics?.standing === 'LOSS'
                  ? 'You are carrying a drawdown right now'
                  : 'You are roughly at breakeven right now'}
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 720 }}>
              The auto-sell engine scans your Indian cash holdings during the 3:00 PM IST window and confirms the close-below-yesterday-low rule after the market close window, so the logic stays faithful to NSE timing while still acting on the same trading day.
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, mt: 2 }}>
              <Chip icon={<AutoAwesomeIcon />} label="3:00 PM pre-close scan" sx={{ bgcolor: 'rgba(94,234,212,0.12)', color: '#99f6e4' }} />
              <Chip icon={<WarningAmberIcon />} label="3:35 PM confirmation + sell" sx={{ bgcolor: 'rgba(251,191,36,0.14)', color: '#fde68a' }} />
              <Chip label={`${holdings.length} holdings tracked`} sx={{ bgcolor: 'rgba(125,211,252,0.12)', color: '#bae6fd' }} />
            </Box>
          </Box>
          <Box
            sx={{
              borderRadius: 3,
              p: 2.2,
              border: '1px solid rgba(148,163,184,0.14)',
              background: 'rgba(15,23,42,0.55)',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              Current standing
            </Typography>
            <Typography variant="h3" fontWeight={900} color={standingColor(safeNumber(metrics?.netPnL))} sx={{ mt: 0.75 }}>
              {formatCurrency(Math.abs(safeNumber(metrics?.netPnL)))}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Net P&L = realised gains plus current unrealised move.
            </Typography>
            <Divider sx={{ my: 2, borderColor: 'rgba(148,163,184,0.12)' }} />
            <Typography variant="body2" color="text.secondary">
              Auto-sell share
            </Typography>
            <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }}>
              {safeToFixed(summary?.autoSellRate ?? 0)}%
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', xl: 'repeat(6, 1fr)' }, gap: 2, mb: 3 }}>
        <MetricCard label="Total Investment" value={formatCurrency(safeNumber(metrics?.totalInvestment))} />
        <MetricCard label="Current Value" value={formatCurrency(safeNumber(metrics?.currentValue))} />
        <MetricCard label="Unrealised P&L" value={formatCurrency(Math.abs(safeNumber(metrics?.totalPnL)))} tone={standingColor(safeNumber(metrics?.totalPnL))} caption={`${safeNumber(metrics?.totalPnL) >= 0 ? '+' : ''}${safeToFixed(metrics?.totalPnLPercent ?? 0)}%`} />
        <MetricCard label="Realised P&L" value={formatCurrency(Math.abs(safeNumber(summary?.realisedPnL)))} tone={standingColor(safeNumber(summary?.realisedPnL))} />
        <MetricCard label="Win Rate" value={`${safeToFixed(summary?.winRate ?? 0)}%`} tone="#fde68a" caption={`${summary?.tradeCount ?? 0} journaled exits`} />
        <MetricCard label="Expectancy" value={formatCurrency(summary?.expectancy ?? 0)} tone="#7dd3fc" />
      </Box>

      {/* AI Risk Assessment Section */}
      {riskAssessmentQuery.data?.success && riskAssessmentQuery.data.riskAssessment && (
        <Paper sx={{ ...sectionPaperSx, mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <ShieldIcon sx={{ color: '#7dd3fc' }} />
            <Typography variant="h6" fontWeight={800}>
              AI Risk Assessment
            </Typography>
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1fr 1fr' }, gap: 3 }}>
            {/* Overall Risk Metrics */}
            <Box>
              <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
                <Box sx={{ flex: 1, p: 2, borderRadius: 2, background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(148,163,184,0.12)' }}>
                  <Typography variant="caption" color="text.secondary">Overall Risk</Typography>
                  <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5, color: riskAssessmentQuery.data.riskAssessment.overallRisk === 'low' ? '#34d399' : riskAssessmentQuery.data.riskAssessment.overallRisk === 'medium' ? '#fde68a' : riskAssessmentQuery.data.riskAssessment.overallRisk === 'high' ? '#f87171' : '#ef4444' }}>
                    {riskAssessmentQuery.data.riskAssessment.overallRisk?.toUpperCase() || 'N/A'}
                  </Typography>
                </Box>
                <Box sx={{ flex: 1, p: 2, borderRadius: 2, background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(148,163,184,0.12)' }}>
                  <Typography variant="caption" color="text.secondary">Risk Score</Typography>
                  <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }}>
                    {safeToFixed(riskAssessmentQuery.data.riskAssessment.riskScore || 0)}
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                {[
                  { label: 'Diversification', value: `${safeToFixed(riskAssessmentQuery.data.riskAssessment.portfolioMetrics?.diversificationScore || 0)}%` },
                  { label: 'Concentration Risk', value: `${safeToFixed(riskAssessmentQuery.data.riskAssessment.portfolioMetrics?.concentrationRisk || 0)}%` },
                  { label: 'Volatility Risk', value: `${safeToFixed(riskAssessmentQuery.data.riskAssessment.portfolioMetrics?.volatilityRisk || 0)}%` },
                  { label: 'Liquidity Risk', value: `${safeToFixed(riskAssessmentQuery.data.riskAssessment.portfolioMetrics?.liquidityRisk || 0)}%` },
                ].map((metric) => (
                  <Box key={metric.label} sx={{ p: 1.5, borderRadius: 2, background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(148,163,184,0.12)' }}>
                    <Typography variant="caption" color="text.secondary">{metric.label}</Typography>
                    <Typography variant="body1" fontWeight={700} sx={{ mt: 0.3 }}>{metric.value}</Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            {/* Recommendations */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>AI Recommendations</Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {(riskAssessmentQuery.data.riskAssessment.recommendations || []).slice(0, 4).map((rec: string, idx: number) => (
                  <Box key={idx} sx={{ p: 1.5, borderRadius: 2, background: 'rgba(125,211,252,0.08)', border: '1px solid rgba(125,211,252,0.2)' }}>
                    <Typography variant="body2" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                      <PsychologyIcon sx={{ fontSize: 16, mt: 0.3, color: '#7dd3fc' }} />
                      {rec}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        </Paper>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.6fr 1fr' }, gap: 3, mb: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          <PerformanceAreaChart
            title="Realised Gains Curve"
            subtitle="Closed trades compounding over time"
            data={analyticsQuery.data?.realisedCurve ?? []}
            color="#f59e0b"
          />
          <PerformanceAreaChart
            title="Current Unrealised Curve"
            subtitle="Snapshot history of open holdings"
            data={analyticsQuery.data?.unrealisedCurve ?? []}
            color="#2dd4bf"
          />
        </Box>

        <Paper sx={sectionPaperSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Style Snapshot
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <MetricCard label="Average Win" value={formatCurrency(summary?.averageWin ?? 0)} tone="#4ade80" />
            <MetricCard label="Average Loss" value={formatCurrency(summary?.averageLoss ?? 0)} tone="#f87171" />
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            This gives you a quick read on whether your current exit behavior is producing a healthy reward-to-damage profile.
          </Typography>
        </Paper>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.7fr 0.95fr' }, gap: 3 }}>
        <Box>
          <Paper sx={{ ...sectionPaperSx, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
              <Box>
                <Typography variant="h6" fontWeight={800}>
                  Holdings Workspace
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Cleaner, denser cards so the stock information stops taking over the page.
                </Typography>
              </Box>
              <Tabs
                value={activeTab}
                onChange={(_event, value) => setActiveTab(value)}
                sx={{
                  minHeight: 40,
                  '& .MuiTab-root': { minHeight: 40, textTransform: 'none', fontWeight: 700 },
                }}
              >
                <Tab label={`Holdings (${holdings.length})`} />
                <Tab label={`Positions (${positions.length})`} />
              </Tabs>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {activeTab === 0 ? (
                holdings.length > 0 ? (
                  holdings.map((holding) => (
                    <HoldingCard
                      key={holding.symbol}
                      holding={holding}
                      onView={() => navigate(`/stock/${holding.symbol}`)}
                      onSell={() => {
                        setSelectedHolding(holding)
                        setSellQuantity(holding.quantity)
                        setSellDialogOpen(true)
                      }}
                    />
                  ))
                ) : (
                  <Alert severity="info">No holdings found in the broker portfolio.</Alert>
                )
              ) : positions.length > 0 ? (
                positions.map((position) => (
                  <PositionCard
                    key={`${position.symbol}-${position.productType}`}
                    position={position}
                    onView={() => navigate(`/stock/${position.symbol}`)}
                  />
                ))
              ) : (
                <Alert severity="info">No open positions found.</Alert>
              )}
            </Box>
          </Paper>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Paper sx={sectionPaperSx}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Typography variant="h6" fontWeight={800}>
                ATH Breakout Alertlist
              </Typography>
              <NorthEastIcon sx={{ color: '#fbbf24', fontSize: 20 }} />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Stocks closest to punching through their high zone in the tracked universe.
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
              {athAlerts.length > 0 ? (
                athAlerts.slice(0, 6).map((stock) => (
                  <Box
                    key={stock.symbol}
                    sx={{
                      p: 1.5,
                      borderRadius: 2.5,
                      border: '1px solid rgba(251,191,36,0.18)',
                      background: 'rgba(245,158,11,0.06)',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Box>
                        <Typography variant="subtitle2" fontWeight={800}>
                          {stock.symbol}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {stock.index} • {stock.exchange}
                        </Typography>
                      </Box>
                      <Typography variant="subtitle2" fontWeight={800} color={stock.distancePercent >= 0 ? '#34d399' : '#fbbf24'}>
                        {stock.distancePercent >= 0 ? '+' : ''}
                        {safeToFixed(stock.distancePercent)}%
                      </Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.8 }}>
                      LTP {formatCurrency(stock.price)} vs high zone {formatCurrency(stock.high52Week)}
                    </Typography>
                  </Box>
                ))
              ) : (
                <Alert severity="info">ATH breakouts will appear here once the tracked universe is refreshed.</Alert>
              )}
            </Box>
          </Paper>

          <Paper sx={sectionPaperSx}>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
              Auto-Sell Activity
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {automationRuns.length > 0 ? (
                automationRuns.slice(0, 6).map((run) => (
                  <Box
                    key={run.id}
                    sx={{
                      p: 1.4,
                      borderRadius: 2.5,
                      border: '1px solid rgba(148,163,184,0.12)',
                      background: 'rgba(15,23,42,0.48)',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="subtitle2" fontWeight={800}>
                        {run.symbol}
                      </Typography>
                      <Chip
                        size="small"
                        label={run.status}
                        sx={{
                          bgcolor:
                            run.status === 'EXECUTED'
                              ? 'rgba(52,211,153,0.14)'
                              : run.status === 'FAILED'
                                ? 'rgba(248,113,113,0.14)'
                                : 'rgba(148,163,184,0.16)',
                          color:
                            run.status === 'EXECUTED'
                              ? '#86efac'
                              : run.status === 'FAILED'
                                ? '#fda4af'
                                : '#cbd5e1',
                        }}
                      />
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
                      {formatRunLabel(run)} • {run.tradeDate}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.8 }}>
                      {run.message ?? 'No extra notes recorded.'}
                    </Typography>
                  </Box>
                ))
              ) : (
                <Alert severity="info">No automation runs logged yet.</Alert>
              )}
            </Box>
          </Paper>

          <Paper sx={sectionPaperSx}>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
              Latest Indian Market News
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {marketNews.length > 0 ? (
                marketNews.slice(0, 4).map((item) => <NewsCard key={item.id} item={item} />)
              ) : (
                <Alert severity="info">Market-moving headlines will appear here after the feed refresh.</Alert>
              )}
            </Box>
          </Paper>
        </Box>
      </Box>

      <Dialog open={sellDialogOpen} onClose={() => setSellDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Sell Holding</DialogTitle>
        <DialogContent>
          {selectedHolding ? (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body1" sx={{ mb: 1 }}>
                {selectedHolding.symbol} • {selectedHolding.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Current price: {formatCurrency(selectedHolding.currentPrice)}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Available quantity: {selectedHolding.quantity}
              </Typography>
              <TextField
                fullWidth
                label="Quantity to sell"
                type="number"
                value={sellQuantity}
                onChange={(event) => {
                  const next = Math.max(1, Math.min(selectedHolding.quantity, Number(event.target.value) || 1))
                  setSellQuantity(next)
                }}
                inputProps={{ min: 1, max: selectedHolding.quantity }}
              />
              <Typography variant="body2" sx={{ mt: 2 }}>
                Estimated realised value: {formatCurrency(sellQuantity * selectedHolding.currentPrice)}
              </Typography>
            </Box>
          ) : null}
          {sellMutation.isError ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {sellMutation.error instanceof Error ? sellMutation.error.message : 'Failed to place the sell order.'}
            </Alert>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSellDialogOpen(false)} sx={{ color: 'text.secondary' }}>
            Cancel
          </Button>
          <Button
            onClick={() => sellMutation.mutate()}
            disabled={sellMutation.isPending}
            variant="contained"
            sx={{
              bgcolor: '#ef4444',
              '&:hover': { bgcolor: '#dc2626' },
            }}
          >
            {sellMutation.isPending ? 'Selling...' : 'Confirm Sell'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default PortfolioPage
