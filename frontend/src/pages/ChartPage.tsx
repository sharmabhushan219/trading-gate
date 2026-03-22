import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { Container, Typography, Button, Box } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import NiftyChart from '../components/Charts/NiftyChart'

const fetchChartData = async () => {
    const res = await axios.get('http://localhost:3001/api/chart')
    return res.data
}

const ChartPage = () => {
    const navigate = useNavigate()
    const { data, isLoading } = useQuery({
        queryKey: ['chart'],
        queryFn: fetchChartData,
        refetchInterval: 60 * 1000
    })

    if (isLoading) return <Typography>Loading chart...</Typography>
    if (!data) return null

    console.log('Chart data:', data) // 👈 check structure first

    return (
        <Box sx={{ p: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            <Button onClick={() => navigate('/')} sx={{ mb: 2 }}>
                ← Back to Gate
            </Button>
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