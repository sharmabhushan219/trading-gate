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
import UpdateIcon from '@mui/icons-material/Update'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { fetchMarketNews } from '../services/gateApi'

const pageShellSx = {
  minHeight: '100vh',
  px: { xs: 2, md: 3.5 },
  py: { xs: 2.5, md: 3.5 },
  background:
    'radial-gradient(circle at top left, rgba(45,212,191,0.15), transparent 26%), radial-gradient(circle at top right, rgba(251,191,36,0.14), transparent 30%), linear-gradient(180deg, #071018 0%, #0d1520 100%)',
}

const panelSx = {
  p: 2.5,
  borderRadius: 4,
  border: '1px solid rgba(148,163,184,0.14)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.66))',
}

const NewsDeskPage = () => {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const newsQuery = useQuery({
    queryKey: ['market-news-full'],
    queryFn: fetchMarketNews,
    refetchInterval: 10 * 60 * 1000,
  })

  if (newsQuery.isLoading) {
    return (
      <Box sx={pageShellSx}>
        <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      </Box>
    )
  }

  if (newsQuery.error || !newsQuery.data?.success) {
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
        <Alert severity="error">{newsQuery.data?.message || 'The 24x7 news desk could not be loaded.'}</Alert>
      </Box>
    )
  }

  const items = newsQuery.data.items

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#5eead4', letterSpacing: '0.18em', fontWeight: 700 }}>
            ALWAYS-ON MARKET INTELLIGENCE
          </Typography>
          <Typography variant="h3" fontWeight={900} sx={{ lineHeight: 1, letterSpacing: '-0.04em' }}>
            News Desk 24x7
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
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.5fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography variant="h5" fontWeight={900} sx={{ mb: 1 }}>
              The news section now works beyond market hours
            </Typography>
            <Typography variant="body1" color="text.secondary">
              This desk keeps pulling and caching Indian market-impacting headlines even when the exchange is closed, so you can prepare for the next session instead of reacting late in the morning.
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
              Feed cadence
            </Typography>
            <Typography variant="h4" fontWeight={900} sx={{ mt: 0.75 }}>
              24 x 7
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Last updated {new Date(newsQuery.data.lastUpdatedAt).toLocaleString('en-IN')}
            </Typography>
          </Box>
        </Box>
      </Paper>

      {items.length === 0 ? (
        <Alert severity="info">No headlines are cached yet. The desk will populate as feeds refresh.</Alert>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {items.map((item) => (
            <Paper key={item.id} sx={panelSx}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 1 }}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Chip
                    label={item.impact}
                    size="small"
                    sx={{
                      bgcolor:
                        item.impact === 'HIGH'
                          ? 'rgba(248,113,113,0.14)'
                          : item.impact === 'MEDIUM'
                            ? 'rgba(251,191,36,0.14)'
                            : 'rgba(45,212,191,0.12)',
                      color:
                        item.impact === 'HIGH'
                          ? '#fca5a5'
                          : item.impact === 'MEDIUM'
                            ? '#fde68a'
                            : '#99f6e4',
                    }}
                  />
                  <Chip label={item.source} size="small" sx={{ bgcolor: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <UpdateIcon sx={{ fontSize: 14 }} />
                  {new Date(item.publishedAt).toLocaleString('en-IN')}
                </Typography>
              </Box>
              <Typography variant="h6" fontWeight={800} sx={{ mb: 0.9 }}>
                {item.headline}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
                {item.summary || 'Open the original source for the full context.'}
              </Typography>
              <Button href={item.link} target="_blank" rel="noreferrer" size="small" sx={{ color: '#7dd3fc', px: 0 }}>
                Open source
              </Button>
            </Paper>
          ))}
        </Box>
      )}
    </Box>
  )
}

export default NewsDeskPage
