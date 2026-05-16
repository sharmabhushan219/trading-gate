import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import LogoutIcon from '@mui/icons-material/Logout'
import RadarIcon from '@mui/icons-material/Radar'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { fetchMarketScout, type ScoutStock } from '../services/gateApi'
import { safeToFixed, safeToLocaleString } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(59,130,246,0.16), transparent 26%), radial-gradient(circle at top right, rgba(250,204,21,0.14), transparent 30%), linear-gradient(180deg, #07111b 0%, #101825 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

const StockCard = ({
  stock,
  metric,
  metricValue,
}: {
  stock: ScoutStock
  metric: string
  metricValue: string
}) => (
  <Box
    sx={{
      p: 1.8,
      borderRadius: 3,
      border: '1px solid rgba(148,163,184,0.12)',
      background: 'rgba(15,23,42,0.46)',
    }}
  >
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.8 }}>
      <Box>
        <Typography variant="subtitle1" fontWeight={800}>
          {stock.symbol}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {stock.sector}
        </Typography>
      </Box>
      <Chip label={stock.index} size="small" sx={{ bgcolor: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }} />
    </Box>
    <Typography variant="body2" color="text.secondary">
      ₹{safeToLocaleString(stock.price)} • PE {safeToFixed(stock.pe)} • ROE {safeToFixed(stock.roe)}%
    </Typography>
    <Typography variant="body2" color="text.secondary">
      Growth: Sales {safeToFixed(stock.salesGrowth)}% • Profit {safeToFixed(stock.profitGrowth)}%
    </Typography>
    <Typography variant="h6" fontWeight={800} sx={{ mt: 1.1 }}>
      {metric}: {metricValue}
    </Typography>
  </Box>
)

const MarketScoutPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const scoutQuery = useQuery({
    queryKey: ['market-scout'],
    queryFn: fetchMarketScout,
    refetchInterval: 30 * 60 * 1000,
  })

  if (scoutQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (scoutQuery.error || !scoutQuery.data?.success) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')}>
            Back to Holdings
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout}>
            Logout
          </Button>
        </Box>
        <Alert severity="error">{scoutQuery.data?.message || 'The Market Scout Agent could not be loaded.'}</Alert>
      </Box>
    )
  }

  const scout = scoutQuery.data

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#7dd3fc', letterSpacing: '0.18em', fontWeight: 700 }}>
            CATEGORY HUNTER
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em' }}>
            Market Scout Agent
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back to Holdings
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
      </Box>

      <Paper sx={{ ...panelSx, mb: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.45fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="h5" fontWeight={900} sx={{ mb: 1 }}>
              A scouting agent that keeps the market short-list actionable
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Instead of scanning every ticker manually, the scout scores a curated Indian universe across quality, momentum, and value so you can jump straight to the best hunting grounds.
            </Typography>
          </Box>
          <Box
            sx={{
              p: 2.2,
              borderRadius: 3,
              border: '1px solid rgba(148,163,184,0.12)',
              background: 'rgba(15,23,42,0.5)',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              Last scan
            </Typography>
            <Typography variant="h4" fontWeight={900} sx={{ mt: 0.75, display: 'flex', alignItems: 'center', gap: 1 }}>
              <RadarIcon sx={{ color: '#7dd3fc' }} />
              {new Date(scout.generatedAt).toLocaleString('en-IN')}
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Best Fundamental Stocks
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 1.5 }}>
            {scout.categories.bestFundamentals.map((stock) => (
              <StockCard
                key={`fundamental-${stock.symbol}`}
                stock={stock}
                metric="Fundamental score"
                metricValue={safeToFixed(stock.fundamentalScore)}
              />
            ))}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Best Momentum Stocks
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 1.5 }}>
            {scout.categories.bestMomentum.map((stock) => (
              <StockCard
                key={`momentum-${stock.symbol}`}
                stock={stock}
                metric="Momentum score"
                metricValue={safeToFixed(stock.momentumScore)}
              />
            ))}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Best PE Stocks With Market Cap Above Rs 500 bn
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 1.5 }}>
            {scout.categories.bestPeOver500Bn.map((stock) => (
              <StockCard
                key={`value-${stock.symbol}`}
                stock={stock}
                metric="PE / Market cap"
                metricValue={`PE ${safeToFixed(stock.pe)} • Rs ${safeToLocaleString(stock.marketCapBn)} bn`}
              />
            ))}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.25 }}>
            How the scout thinks
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1 }}>
            {scout.notes.map((note) => (
              <Typography key={note} variant="body2" color="text.secondary">
                {note}
              </Typography>
            ))}
          </Box>
        </Paper>
      </Box>
    </Box>
  )
}

export default MarketScoutPage
