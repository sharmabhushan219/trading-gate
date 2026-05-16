import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import LogoutIcon from '@mui/icons-material/Logout'
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium'
import DownloadIcon from '@mui/icons-material/Download'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { downloadProjectReportPdf, fetchRecommendations } from '../services/gateApi'
import { safeToFixed, safeToLocaleString } from '../utils/formatters'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(245,158,11,0.16), transparent 26%), radial-gradient(circle at top right, rgba(168,85,247,0.14), transparent 30%), linear-gradient(180deg, #0a1018 0%, #111827 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.68))',
}

const formatCurrency = (value: number) =>
  `₹${safeToLocaleString(value, { maximumFractionDigits: 2 })}`

const RecommendationsPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const recommendationsQuery = useQuery({
    queryKey: ['recommendations'],
    queryFn: fetchRecommendations,
    refetchInterval: 10 * 60 * 1000,
  })

  const handleDownloadReport = async () => {
    const blob = await downloadProjectReportPdf()
    const url = window.URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'trade-gate-build-summary.pdf'
    anchor.click()
    window.URL.revokeObjectURL(url)
  }

  if (recommendationsQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (recommendationsQuery.error || !recommendationsQuery.data?.success) {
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
        <Alert severity="error">{recommendationsQuery.data?.message || 'The recommendations page could not be loaded.'}</Alert>
      </Box>
    )
  }

  const { snapshot, investorPlaybooks, buildSuggestions, macroImplications } = recommendationsQuery.data

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#fcd34d', letterSpacing: '0.18em', fontWeight: 700 }}>
            FUND MANAGER PLAYBOOK
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em' }}>
            Recommendations
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/portfolio')} sx={{ color: '#7dd3fc', borderColor: 'rgba(125,211,252,0.4)' }}>
            Back to Holdings
          </Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => void handleDownloadReport()} sx={{ color: '#fde68a', borderColor: 'rgba(252,211,77,0.42)' }}>
            Download PDF Report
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
              What I would build next if this were my fund dashboard
            </Typography>
            <Typography variant="body1" color="text.secondary">
              These recommendations combine your current book, your journal behavior, and the cross-market regime. The idea is simple: protect capital first, then scale what has proven edge.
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
              Current snapshot
            </Typography>
            <Typography variant="h4" fontWeight={900} sx={{ mt: 0.75 }}>
              {snapshot.macroRegime}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Net: {formatCurrency(snapshot.portfolio.netPnL)} • Win rate: {safeToFixed(snapshot.journal.winRate)}%
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.2fr 1fr' }, gap: 3, mb: 3 }}>
        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Investor-Inspired Playbooks
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {investorPlaybooks.map((playbook) => (
              <Box
                key={playbook.title}
                sx={{
                  p: 1.8,
                  borderRadius: 3,
                  border: '1px solid rgba(148,163,184,0.12)',
                  background: 'rgba(15,23,42,0.46)',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.8 }}>
                  <WorkspacePremiumIcon sx={{ fontSize: 18, color: '#fbbf24' }} />
                  <Typography variant="subtitle1" fontWeight={800}>
                    {playbook.title}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.9 }}>
                  {playbook.focus}
                </Typography>
                <Typography variant="body2">
                  {playbook.action}
                </Typography>
              </Box>
            ))}
          </Box>
        </Paper>

        <Paper sx={panelSx}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
            Macro-Aware Guidance
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
            {macroImplications.map((implication, index) => (
              <Box
                key={`${implication}-${index}`}
                sx={{
                  p: 1.5,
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

      <Paper sx={panelSx}>
        <Typography variant="h6" fontWeight={800} sx={{ mb: 1.5 }}>
          Highest-ROI Features To Build Next
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr 1fr' }, gap: 1.5 }}>
          {buildSuggestions.map((item) => (
            <Box
              key={item.title}
              sx={{
                p: 1.8,
                borderRadius: 3,
                border: '1px solid rgba(148,163,184,0.12)',
                background: 'rgba(15,23,42,0.46)',
              }}
            >
              <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.8 }}>
                {item.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.9 }}>
                {item.reason}
              </Typography>
              <Typography variant="body2">
                {item.impact}
              </Typography>
            </Box>
          ))}
        </Box>
      </Paper>
    </Box>
  )
}

export default RecommendationsPage
