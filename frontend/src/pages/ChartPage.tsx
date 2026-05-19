import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Container, Typography, Button, Box, Alert, ButtonGroup } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import LogoutIcon from '@mui/icons-material/Logout'
import NiftyChart from '../components/Charts/NiftyChart'
import { fetchChartData } from '../services/gateApi'
import { useAuth } from '../auth/AuthProvider'

const ChartPage = () => {
    const navigate = useNavigate()
    const { logout } = useAuth()
    const [timeframe, setTimeframe] = useState('15M')

    const { data, isLoading, error } = useQuery({
        queryKey: ['chart', timeframe],
        queryFn: () => fetchChartData(timeframe),
        refetchInterval: 60 * 1000
    })

    if (isLoading) return <Typography sx={{ p: 3, color: 'white' }}>Loading chart...</Typography>
    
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
            
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h5" color="white">
                    NIFTY 50 — {timeframe} Chart
                </Typography>
                
                <ButtonGroup variant="outlined" aria-label="timeframe selection">
                    <Button 
                        onClick={() => setTimeframe('15M')}
                        variant={timeframe === '15M' ? 'contained' : 'outlined'}
                    >15M</Button>
                    <Button 
                        onClick={() => setTimeframe('1D')}
                        variant={timeframe === '1D' ? 'contained' : 'outlined'}
                    >1D</Button>
                    <Button 
                        onClick={() => setTimeframe('1W')}
                        variant={timeframe === '1W' ? 'contained' : 'outlined'}
                    >1W</Button>
                    <Button 
                        onClick={() => setTimeframe('1M')}
                        variant={timeframe === '1M' ? 'contained' : 'outlined'}
                    >1M</Button>
                </ButtonGroup>
            </Box>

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
