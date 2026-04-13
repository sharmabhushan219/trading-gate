import { useQuery } from '@tanstack/react-query'
import { Container, Typography, Button, Box, Alert } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import LogoutIcon from '@mui/icons-material/Logout'
import NiftyChart from '../components/Charts/NiftyChart'
import { fetchChartData } from '../services/gateApi'
import { useAuth } from '../auth/AuthProvider'

const ChartPage = () => {
    const navigate = useNavigate()
    const { logout } = useAuth()
    const { data, isLoading, error } = useQuery({
        queryKey: ['chart'],
        queryFn: fetchChartData,
        refetchInterval: 60 * 1000
    })

    if (isLoading) return <Typography>Loading chart...</Typography>
    
    if (error) return (
        <Container maxWidth="md" sx={{ mt: 4 }}>
            <Alert severity="error" sx={{ mb: 2 }}>
                Failed to load chart data. {error instanceof Error ? error.message : 'Unknown error'}
            </Alert>
            <Button variant="contained" onClick={() => navigate('/')}>
                Back to Gate
            </Button>
        </Container>
    )
    
    if (!data || data.success === false) return (
        <Container maxWidth="md" sx={{ mt: 4 }}>
            <Alert severity="warning" sx={{ mb: 2 }}>
                {data?.message || 'No chart data available'}
            </Alert>
            <Button variant="contained" onClick={() => navigate('/')}>
                Back to Gate
            </Button>
        </Container>
    )

    console.log('Chart data:', data) // 👈 check structure first

    return (
        <Box sx={{ p: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                <Button onClick={() => navigate('/')}>
                    ← Back to Gate
                </Button>
                <Button startIcon={<LogoutIcon />} onClick={logout}>
                    Logout
                </Button>
            </Box>
            <Typography variant="h5" sx={{ mb: 3 }}>
                NIFTY 50 — 15min Chart
            </Typography>
            <NiftyChart
                candles={data.candles}
                ema20={data.indicators.ema20}
                rsi={data.indicators.rsi}
                macd={data.indicators.macd}
                resistance={data.levels.resistance}
                support={data.levels.support}
            />
        </Box>
    )
}

export default ChartPage
