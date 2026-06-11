import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import LogoutIcon from '@mui/icons-material/Logout'
import DownloadIcon from '@mui/icons-material/Download'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  getYearlyPnL,
  getMonthlyPnL,
  getPnLMetrics,
  getSectorPnL,
  getTradeDetails,
  exportPnLReport,
} from '../services/gateApi'
import { safeToFixed, safeToLocaleString } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(59,130,246,0.16), transparent 28%), radial-gradient(circle at top right, rgba(34,197,94,0.12), transparent 30%), linear-gradient(180deg, #070d18 0%, #0b1220 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148, 163, 184, 0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

const formatCurrency = (value: number) =>
  `₹${safeToLocaleString(value, { maximumFractionDigits: 2 })}`

const toneFor = (value: number) => (value >= 0 ? '#34d399' : '#f87171')

const MetricCard = ({
  label,
  value,
  tone = '#e2e8f0',
  subtext,
}: {
  label: string
  value: string
  tone?: string
  subtext?: string
}) => (
  <Box
    sx={{
      p: 2,
      borderRadius: 3,
      border: '1px solid rgba(148,163,184,0.12)',
      background: 'rgba(15,23,42,0.5)',
    }}
  >
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="h6" fontWeight={800} color={tone} sx={{ mt: 0.5 }}>
      {value}
    </Typography>
    {subtext && (
      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
        {subtext}
      </Typography>
    )}
  </Box>
)

const PnLAnalyticsPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())

  const yearlyQuery = useQuery({
    queryKey: ['pnl-yearly'],
    queryFn: getYearlyPnL,
  })

  const monthlyQuery = useQuery({
    queryKey: ['pnl-monthly', selectedYear],
    queryFn: () => getMonthlyPnL(selectedYear),
  })

  const metricsQuery = useQuery({
    queryKey: ['pnl-metrics', selectedYear],
    queryFn: () => getPnLMetrics(selectedYear),
  })

  const sectorQuery = useQuery({
    queryKey: ['pnl-sector', selectedYear],
    queryFn: () => getSectorPnL(selectedYear),
  })

  const tradesQuery = useQuery({
    queryKey: ['pnl-trades', selectedYear],
    queryFn: () => getTradeDetails(selectedYear),
  })

  const years = useMemo(() => {
    if (!yearlyQuery.data?.data) return []
    return yearlyQuery.data.data.map((y) => y.year).sort((a, b) => b - a)
  }, [yearlyQuery.data])

  const handleExport = async () => {
    const blob = await exportPnLReport(selectedYear)
    const url = window.URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `pnl-report-${selectedYear}-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    window.URL.revokeObjectURL(url)
  }

  const isLoading = yearlyQuery.isLoading || monthlyQuery.isLoading || metricsQuery.isLoading

  if (isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/journal')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back to Journal
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  const metrics = metricsQuery.data?.data
  const trades = tradesQuery.data?.data || []
  const sectors = sectorQuery.data?.data || []

  return (
    <Box sx={pageShellSx}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3, alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#60a5fa', letterSpacing: '0.18em', fontWeight: 700 }}>
            PERFORMANCE ANALYTICS
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ letterSpacing: '-0.04em', lineHeight: 1 }}>
            P&L Report
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
          <Select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value as number)}
            sx={{ color: '#e2e8f0', minWidth: 120 }}
          >
            {years.map((year) => (
              <MenuItem key={year} value={year}>
                {year}
              </MenuItem>
            ))}
          </Select>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={() => void handleExport()}
            sx={{ color: '#fde68a', borderColor: 'rgba(252,211,77,0.4)' }}
          >
            Export CSV
          </Button>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/journal')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
      </Box>

      {/* Summary Cards */}
      {metrics && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(6, 1fr)' }, gap: 2, mb: 3 }}>
          <MetricCard
            label="Realised P&L"
            value={formatCurrency(metrics.totalRealisedPnL)}
            tone={toneFor(metrics.totalRealisedPnL)}
          />
          <MetricCard
            label="Unrealised P&L"
            value={formatCurrency(metrics.totalUnrealisedPnL)}
            tone={toneFor(metrics.totalUnrealisedPnL)}
          />
          <MetricCard
            label="Total P&L"
            value={formatCurrency(metrics.totalPnL)}
            tone={toneFor(metrics.totalPnL)}
          />
          <MetricCard
            label="Win Rate"
            value={`${safeToFixed(metrics.winRate)}%`}
            tone="#fde68a"
            subtext={`${metrics.winTrades}W / ${metrics.lossTrades}L`}
          />
          <MetricCard
            label="Avg P&L/Trade"
            value={formatCurrency(metrics.averagePnLPerTrade)}
            tone={toneFor(metrics.averagePnLPerTrade)}
          />
          <MetricCard
            label="Profit Factor"
            value={metrics.profitFactor === Infinity ? '∞' : safeToFixed(metrics.profitFactor)}
            tone={metrics.profitFactor > 1 ? '#34d399' : '#f87171'}
          />
        </Box>
      )}

      {/* Monthly Breakdown */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.5fr 1fr' }, gap: 3, mb: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
            Monthly Breakdown
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ '& th': { borderColor: 'rgba(148,163,184,0.14)', color: '#cbd5e1' } }}>
                  <TableCell>Month</TableCell>
                  <TableCell align="right">Trades</TableCell>
                  <TableCell align="right">Win %</TableCell>
                  <TableCell align="right">Realised P&L</TableCell>
                  <TableCell align="right">Unrealised</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {monthlyQuery.data?.data?.map((month) => (
                  <TableRow
                    key={month.month}
                    sx={{
                      '& td': { borderColor: 'rgba(148,163,184,0.14)' },
                      '&:hover': { bgcolor: 'rgba(15,23,42,0.6)' },
                    }}
                  >
                    <TableCell>{month.monthName}</TableCell>
                    <TableCell align="right">{month.tradesCount}</TableCell>
                    <TableCell align="right">{safeToFixed(month.winRate)}%</TableCell>
                    <TableCell align="right" sx={{ color: toneFor(month.realisedPnL), fontWeight: 600 }}>
                      {formatCurrency(month.realisedPnL)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: toneFor(month.unrealisedPnL) }}>
                      {formatCurrency(month.unrealisedPnL)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        {/* Sector Breakdown */}
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
            Sector Performance
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {sectors.map((sector) => (
              <Box
                key={sector.sector}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: '1px solid rgba(148,163,184,0.12)',
                  background: 'rgba(15,23,42,0.4)',
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                  <Typography variant="subtitle2" fontWeight={700}>
                    {sector.sector}
                  </Typography>
                  <Chip
                    size="small"
                    label={`${sector.tradesCount} trades`}
                    sx={{ bgcolor: 'rgba(148,163,184,0.12)', color: '#cbd5e1', height: 24 }}
                  />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                  <Typography variant="body2" color={toneFor(sector.realisedPnL)} fontWeight={600}>
                    {formatCurrency(sector.realisedPnL)}
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#94a3b8' }}>
                    {safeToFixed(sector.winRate)}% win
                  </Typography>
                </Box>
              </Box>
            ))}
            {sectors.length === 0 && (
              <Alert severity="info">No trades to show</Alert>
            )}
          </Box>
        </Paper>
      </Box>

      {/* Trade Details Table */}
      <Paper sx={panelSx}>
        <Typography variant="h6" fontWeight={800} sx={{ mb: 2 }}>
          Trade Details
        </Typography>
        <TableContainer sx={{ maxHeight: 600 }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow sx={{ '& th': { borderColor: 'rgba(148,163,184,0.14)', color: '#cbd5e1' } }}>
                <TableCell>Symbol</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell align="right">Entry</TableCell>
                <TableCell align="right">Exit</TableCell>
                <TableCell align="right">P&L</TableCell>
                <TableCell align="right">%</TableCell>
                <TableCell>Reason</TableCell>
                <TableCell>Date</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {trades.map((trade, idx) => (
                <TableRow
                  key={idx}
                  sx={{
                    '& td': { borderColor: 'rgba(148,163,184,0.14)' },
                    '&:hover': { bgcolor: 'rgba(15,23,42,0.6)' },
                  }}
                >
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>
                      {trade.symbol}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">{trade.quantity}</TableCell>
                  <TableCell align="right">{safeToFixed(trade.averagePrice)}</TableCell>
                  <TableCell align="right">{safeToFixed(trade.exitPrice)}</TableCell>
                  <TableCell align="right" sx={{ color: toneFor(trade.realisedPnL), fontWeight: 600 }}>
                    {formatCurrency(trade.realisedPnL)}
                  </TableCell>
                  <TableCell align="right" sx={{ color: toneFor(trade.realisedPnL) }}>
                    {safeToFixed(trade.realisedPnLPercent)}%
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={trade.reason.replace(/_/g, ' ')}
                      sx={{ bgcolor: 'rgba(148,163,184,0.12)', color: '#cbd5e1', height: 24 }}
                    />
                  </TableCell>
                  <TableCell>{trade.soldAt}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {trades.length === 0 && (
            <Box sx={{ p: 2 }}>
              <Alert severity="info">No trades found for this period</Alert>
            </Box>
          )}
        </TableContainer>
      </Paper>
    </Box>
  )
}

export default PnLAnalyticsPage
