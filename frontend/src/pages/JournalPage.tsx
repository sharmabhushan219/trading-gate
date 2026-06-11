import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Typography,
} from '@mui/material'
import LogoutIcon from '@mui/icons-material/Logout'
import DownloadIcon from '@mui/icons-material/Download'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import InsightsIcon from '@mui/icons-material/Insights'
import CloudSyncIcon from '@mui/icons-material/CloudSync'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import PerformanceAreaChart from '../components/Charts/PerformanceAreaChart'
import {
  downloadJournalExport,
  fetchJournalAnalytics,
  syncJournalFromBroker,
  getJournalSyncStatus,
  type JournalEntry,
} from '../services/gateApi'
import { safeToFixed, safeToLocaleString } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(124,58,237,0.16), transparent 28%), radial-gradient(circle at top right, rgba(45,212,191,0.12), transparent 30%), linear-gradient(180deg, #070d18 0%, #0b1220 100%)',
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

const MetricPill = ({
  label,
  value,
  tone = '#e2e8f0',
}: {
  label: string
  value: string
  tone?: string
}) => (
  <Box
    sx={{
      p: 1.75,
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
  </Box>
)

const EntryCard = ({ entry }: { entry: JournalEntry }) => {
  const pnl = entry.realisedPnL

  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 3,
        border: '1px solid rgba(148,163,184,0.12)',
        background: 'rgba(15,23,42,0.48)',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.75 }}>
            <Typography variant="subtitle1" fontWeight={800}>
              {entry.symbol}
            </Typography>
            <Chip
              size="small"
              label={entry.source}
              sx={{
                bgcolor: entry.source === 'AUTO' ? 'rgba(45,212,191,0.14)' : 'rgba(196,181,253,0.14)',
                color: entry.source === 'AUTO' ? '#99f6e4' : '#ddd6fe',
              }}
            />
            <Chip size="small" label={entry.reason.replaceAll('_', ' ')} sx={{ bgcolor: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }} />
          </Box>
          <Typography variant="body2" color="text.secondary">
            {entry.name}
          </Typography>
        </Box>
        <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
          <Typography variant="h6" fontWeight={800} color={toneFor(pnl)}>
            {formatCurrency(Math.abs(pnl))}
          </Typography>
          <Typography variant="body2" color={toneFor(pnl)}>
            {pnl >= 0 ? '+' : ''}
            {safeToFixed(entry.realisedPnLPercent)}%
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' },
          gap: 1.5,
          mt: 2,
        }}
      >
        <MetricPill label="Quantity" value={String(entry.quantity)} />
        <MetricPill label="Average" value={formatCurrency(entry.averagePrice)} />
        <MetricPill label="Exit" value={formatCurrency(entry.exitPrice)} />
        <MetricPill label="Exchange" value={entry.exchange} />
        <MetricPill label="Sold At" value={new Date(entry.soldAt).toLocaleDateString('en-IN')} />
      </Box>
    </Box>
  )
}

const JournalPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [syncDialogOpen, setSyncDialogOpen] = useState(false)
  const [syncResult, setSyncResult] = useState<any>(null)

  const journalQuery = useQuery({
    queryKey: ['journal-analytics'],
    queryFn: fetchJournalAnalytics,
    refetchInterval: 60000,
  })

  const syncStatusQuery = useQuery({
    queryKey: ['journal-sync-status'],
    queryFn: getJournalSyncStatus,
    refetchInterval: 120000,
  })

  const syncMutation = useMutation({
    mutationFn: syncJournalFromBroker,
    onSuccess: (data) => {
      setSyncResult(data)
      syncStatusQuery.refetch()
      journalQuery.refetch()
    },
  })

  const bestReason = useMemo(() => {
    const reasons = journalQuery.data?.reasons ?? []
    return [...reasons].sort((a, b) => b.pnl - a.pnl)[0]
  }, [journalQuery.data])

  const bestDay = useMemo(() => {
    const days = journalQuery.data?.byDay ?? []
    return [...days].sort((a, b) => b.pnl - a.pnl)[0]
  }, [journalQuery.data])

  const handleExport = async () => {
    const blob = await downloadJournalExport()
    const url = window.URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `trade-journal-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    window.URL.revokeObjectURL(url)
  }

  if (journalQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back to Holdings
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

  if (journalQuery.error || !journalQuery.data || !journalQuery.data.success) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back to Holdings
          </Button>
          <Button variant="outlined" startIcon={<LogoutIcon />} onClick={logout} sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}>
            Logout
          </Button>
        </Box>
        <Alert severity="error">
          {journalQuery.data && !journalQuery.data.success
            ? 'Journal analytics is available but the API returned an error payload. The page is staying safe instead of crashing now.'
            : 'The journal analytics workspace could not be loaded.'}
        </Alert>
      </Box>
    )
  }

  const { summary, reasons, byDay, realisedCurve, unrealisedCurve, entries } = journalQuery.data

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#c4b5fd', letterSpacing: '0.18em', fontWeight: 700 }}>
            TRADE REVIEW LAB
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ letterSpacing: '-0.04em', lineHeight: 1 }}>
            Journal Analytics
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={syncMutation.isPending ? <CircularProgress size={20} /> : <CloudSyncIcon />}
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            sx={{ color: '#60a5fa', borderColor: 'rgba(96,165,250,0.4)' }}
            title="Sync trades from AngelOne broker account"
          >
            {syncMutation.isPending ? 'Syncing...' : 'Sync from AngelOne'}
          </Button>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate('/portfolio')}
            sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}
          >
            Back to Holdings
          </Button>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={() => void handleExport()}
            sx={{ color: '#fde68a', borderColor: 'rgba(252,211,77,0.4)' }}
          >
            Download CSV
          </Button>
          <Button
            variant="outlined"
            startIcon={<InsightsIcon />}
            onClick={() => navigate('/analytics')}
            sx={{ color: '#a78bfa', borderColor: 'rgba(167,139,250,0.4)' }}
          >
            P&L Analytics
          </Button>
          <Button
            variant="outlined"
            startIcon={<LogoutIcon />}
            onClick={logout}
            sx={{ color: '#fda4af', borderColor: 'rgba(251,113,133,0.36)' }}
          >
            Logout
          </Button>
        </Box>
      </Box>

      {syncStatusQuery.data?.lastSyncAt && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Last synced: {new Date(syncStatusQuery.data.lastSyncAt).toLocaleString('en-IN')} ({syncStatusQuery.data.syncedCount} entries)
        </Alert>
      )}

      <Paper sx={{ ...panelSx, mb: 3, position: 'relative', overflow: 'hidden' }}>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(120deg, rgba(124,58,237,0.18), transparent 36%), linear-gradient(240deg, rgba(45,212,191,0.14), transparent 34%)',
            pointerEvents: 'none',
          }}
        />
        <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.4fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="h5" fontWeight={900} sx={{ mb: 1 }}>
              Understand your style, not just your score
            </Typography>
            <Typography variant="body1" color="text.secondary">
              This workspace shows whether your sell behavior is actually paying you for the risk you are taking. The goal is to help you decide if your style is disciplined, repeatable, and profitable in the Indian market environment you trade.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', mt: 2 }}>
              <Chip icon={<InsightsIcon />} label={`${summary.tradeCount} exits studied`} sx={{ bgcolor: 'rgba(125,211,252,0.12)', color: '#bae6fd' }} />
              <Chip label={`${safeToFixed(summary.winRate)}% win rate`} sx={{ bgcolor: 'rgba(52,211,153,0.12)', color: '#86efac' }} />
              <Chip label={`${safeToFixed(summary.autoSellRate)}% auto exits`} sx={{ bgcolor: 'rgba(196,181,253,0.14)', color: '#ddd6fe' }} />
            </Box>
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
              Current edge read
            </Typography>
            <Typography variant="h3" fontWeight={900} color={toneFor(summary.expectancy)} sx={{ mt: 0.75 }}>
              {formatCurrency(summary.expectancy)}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Expectancy per journaled exit. Positive is healthy, negative means the current process is leaking edge.
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', xl: 'repeat(6, 1fr)' }, gap: 2, mb: 3 }}>
        <MetricPill label="Realised P&L" value={formatCurrency(summary.realisedPnL)} tone={toneFor(summary.realisedPnL)} />
        <MetricPill label="Current Unrealised" value={formatCurrency(summary.currentUnrealisedPnL)} tone={toneFor(summary.currentUnrealisedPnL)} />
        <MetricPill label="Current Net" value={formatCurrency(summary.currentNetPnL)} tone={toneFor(summary.currentNetPnL)} />
        <MetricPill label="Average Win" value={formatCurrency(summary.averageWin)} tone="#4ade80" />
        <MetricPill label="Average Loss" value={formatCurrency(summary.averageLoss)} tone="#f87171" />
        <MetricPill label="Win Rate" value={`${safeToFixed(summary.winRate)}%`} tone="#fde68a" />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.55fr 1fr' }, gap: 3, mb: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          <PerformanceAreaChart
            title="Realised Equity Curve"
            subtitle="How your closed exits are compounding"
            data={realisedCurve}
            color="#8b5cf6"
          />
          <PerformanceAreaChart
            title="Open Book Pressure"
            subtitle="How your unrealised book has been behaving"
            data={unrealisedCurve}
            color="#2dd4bf"
          />
        </Box>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Behavioral Clues
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">
                Best performing exit reason
              </Typography>
              <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 0.4 }}>
                {bestReason ? bestReason.reason.replaceAll('_', ' ') : 'Not enough data'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {bestReason ? `${bestReason.count} exits • ${formatCurrency(bestReason.pnl)}` : 'Log more exits to surface a pattern.'}
              </Typography>
            </Box>
            <Divider sx={{ borderColor: 'rgba(148,163,184,0.12)' }} />
            <Box>
              <Typography variant="caption" color="text.secondary">
                Strongest day of the week
              </Typography>
              <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 0.4 }}>
                {bestDay ? bestDay.day : 'Not enough data'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {bestDay ? `${bestDay.count} exits • ${formatCurrency(bestDay.pnl)}` : 'Day-level edge will appear here once your journal grows.'}
              </Typography>
            </Box>
          </Box>
        </Paper>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '0.95fr 1.45fr' }, gap: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Reason Breakdown
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, mb: 2 }}>
            {reasons.length > 0 ? (
              reasons.map((reason) => (
                <Box
                  key={reason.reason}
                  sx={{
                    p: 1.5,
                    borderRadius: 2.5,
                    border: '1px solid rgba(148,163,184,0.12)',
                    background: 'rgba(15,23,42,0.46)',
                  }}
                >
                  <Typography variant="subtitle2" fontWeight={800}>
                    {reason.reason.replaceAll('_', ' ')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                    {reason.count} exits • {formatCurrency(reason.pnl)}
                  </Typography>
                </Box>
              ))
            ) : (
              <Alert severity="info">No exits have been journaled yet.</Alert>
            )}
          </Box>

          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Day Breakdown
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {byDay.length > 0 ? (
              byDay.map((day) => (
                <Box
                  key={day.day}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 1,
                    p: 1.4,
                    borderRadius: 2.5,
                    border: '1px solid rgba(148,163,184,0.12)',
                    background: 'rgba(15,23,42,0.46)',
                  }}
                >
                  <Box>
                    <Typography variant="subtitle2" fontWeight={800}>
                      {day.day}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {day.count} exits
                    </Typography>
                  </Box>
                  <Typography variant="subtitle2" fontWeight={800} color={toneFor(day.pnl)}>
                    {formatCurrency(day.pnl)}
                  </Typography>
                </Box>
              ))
            ) : null}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Exit Log
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {entries.length > 0 ? (
              entries.map((entry) => <EntryCard key={entry.id} entry={entry} />)
            ) : (
              <Alert severity="info">
                As you sell holdings, the journal will record the realised profit or loss here and make it downloadable.
              </Alert>
            )}
          </Box>
        </Paper>
      </Box>

      <Dialog open={syncDialogOpen || Boolean(syncResult)} onClose={() => { setSyncDialogOpen(false); setSyncResult(null) }}>
        <DialogTitle sx={{ fontWeight: 800 }}>
          {syncMutation.isPending ? 'Syncing Journal...' : 'Sync Results'}
        </DialogTitle>
        <DialogContent sx={{ minWidth: 400, pt: 2 }}>
          {syncMutation.isPending ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress />
              <Typography color="text.secondary">Fetching trades from AngelOne broker...</Typography>
            </Box>
          ) : syncResult ? (
            <Box>
              <Alert severity={syncResult.success ? 'success' : 'error'} sx={{ mb: 2 }}>
                {syncResult.message}
              </Alert>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2, mb: 2 }}>
                <Box sx={{ p: 1.5, bgcolor: 'rgba(52,211,153,0.1)', borderRadius: 2 }}>
                  <Typography variant="caption" color="text.secondary">Created</Typography>
                  <Typography variant="h6" fontWeight={800} sx={{ color: '#34d399' }}>{syncResult.created}</Typography>
                </Box>
                <Box sx={{ p: 1.5, bgcolor: 'rgba(96,165,250,0.1)', borderRadius: 2 }}>
                  <Typography variant="caption" color="text.secondary">Updated</Typography>
                  <Typography variant="h6" fontWeight={800} sx={{ color: '#60a5fa' }}>{syncResult.updated}</Typography>
                </Box>
                <Box sx={{ p: 1.5, bgcolor: 'rgba(168,85,247,0.1)', borderRadius: 2 }}>
                  <Typography variant="caption" color="text.secondary">Skipped</Typography>
                  <Typography variant="h6" fontWeight={800} sx={{ color: '#a855f7' }}>{syncResult.skipped}</Typography>
                </Box>
                <Box sx={{ p: 1.5, bgcolor: 'rgba(248,113,113,0.1)', borderRadius: 2 }}>
                  <Typography variant="caption" color="text.secondary">Failed</Typography>
                  <Typography variant="h6" fontWeight={800} sx={{ color: '#f87171' }}>{syncResult.failed}</Typography>
                </Box>
              </Box>
              {syncResult.details && syncResult.details.length > 0 && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>Details</Typography>
                  <Box sx={{ maxHeight: 250, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {syncResult.details.map((detail: any, idx: number) => (
                      <Box key={idx} sx={{ p: 1, bgcolor: 'rgba(15,23,42,0.5)', borderRadius: 1, fontSize: '0.85rem' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                          <Typography variant="caption" fontWeight={700}>{detail.symbol}</Typography>
                          <Chip size="small" label={detail.action} variant="outlined" sx={{ height: 20 }} />
                        </Box>
                        {detail.reason && <Typography variant="caption" color="text.secondary">{detail.reason}</Typography>}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          ) : null}
        </DialogContent>
      </Dialog>
    </Box>
  )
}

export default JournalPage
