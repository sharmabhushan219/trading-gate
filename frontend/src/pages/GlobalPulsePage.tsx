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
import PublicIcon from '@mui/icons-material/Public'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { fetchGlobalMacro } from '../services/gateApi'
import { safeToFixed } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(14,165,233,0.15), transparent 26%), radial-gradient(circle at top right, rgba(34,197,94,0.12), transparent 28%), linear-gradient(180deg, #08111d 0%, #0b1523 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

const toneColor = (tone: string) => {
  if (['RISK_ON', 'TAILWIND', 'DOMESTIC_TAILWIND'].includes(tone)) return '#34d399'
  if (['RISK_OFF', 'HEADWIND', 'IMPORT_HEADWIND'].includes(tone)) return '#f87171'
  return '#cbd5e1'
}

const regimeTone = (regime: string) => {
  if (regime === 'RISK_ON') return '#34d399'
  if (regime === 'DEFENSIVE') return '#f87171'
  return '#fbbf24'
}

const GlobalPulsePage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const macroQuery = useQuery({
    queryKey: ['global-macro'],
    queryFn: fetchGlobalMacro,
    refetchInterval: 15 * 60 * 1000,
  })

  if (macroQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (macroQuery.error || !macroQuery.data?.success) {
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
        <Alert severity="error">{macroQuery.data?.message || 'The global pulse dashboard could not be loaded.'}</Alert>
      </Box>
    )
  }

  const data = macroQuery.data

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#7dd3fc', letterSpacing: '0.18em', fontWeight: 700 }}>
            CROSS-MARKET INTELLIGENCE
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em' }}>
            Global Pulse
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
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.4fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="h5" fontWeight={900} sx={{ mb: 1 }}>
              Read the world before you trade India
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Fund managers rarely look at Indian equities in isolation. This page tracks US risk appetite, volatility, crude, rates, the dollar, the rupee, and Asia so your portfolio decisions are informed by the cross-market backdrop.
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
              Current regime
            </Typography>
            <Typography variant="h3" fontWeight={900} color={regimeTone(data.regime)} sx={{ mt: 0.75 }}>
              {data.regime}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Updated {new Date(data.lastUpdatedAt).toLocaleString('en-IN')}
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.45fr 1fr' }, gap: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Global Signals
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 1.5 }}>
            {data.signals.map((signal) => (
              <Box
                key={signal.id}
                sx={{
                  p: 1.8,
                  borderRadius: 3,
                  border: '1px solid rgba(148,163,184,0.12)',
                  background: 'rgba(15,23,42,0.48)',
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <PublicIcon sx={{ fontSize: 18, color: '#7dd3fc' }} />
                    <Typography variant="subtitle1" fontWeight={800}>
                      {signal.label}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={signal.tone.replaceAll('_', ' ')}
                    sx={{
                      bgcolor: `${toneColor(signal.tone)}22`,
                      color: toneColor(signal.tone),
                    }}
                  />
                </Box>
                <Typography variant="h5" fontWeight={800}>
                  {signal.value}
                </Typography>
                <Typography variant="body2" color={toneColor(signal.tone)} sx={{ mt: 0.5 }}>
                  {signal.change >= 0 ? '+' : ''}
                  {safeToFixed(signal.change)} ({signal.changePercent >= 0 ? '+' : ''}
                  {safeToFixed(signal.changePercent)}%)
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.1 }}>
                  {signal.indiaImpact}
                </Typography>
              </Box>
            ))}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            India Implications
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {data.implications.map((implication, index) => (
              <Box
                key={`${implication}-${index}`}
                sx={{
                  p: 1.6,
                  borderRadius: 2.5,
                  border: '1px solid rgba(148,163,184,0.12)',
                  background: 'rgba(15,23,42,0.46)',
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  {implication}
                </Typography>
              </Box>
            ))}
          </Box>
        </Paper>
      </Box>
    </Box>
  )
}

export default GlobalPulsePage
