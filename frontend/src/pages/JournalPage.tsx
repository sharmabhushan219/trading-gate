import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import {
    Container, Typography, Paper, Box,
    Button, Chip, Alert
} from '@mui/material'
import { useNavigate } from 'react-router-dom'

const fetchPaperTrades = async () => {
    const res = await axios.get('http://localhost:3001/api/paper-trades')
    return res.data
}

const JournalPage = () => {
    const navigate = useNavigate()
    const queryClient = useQueryClient()

    const { data: trades = [], isLoading } = useQuery({
        queryKey: ['paper-trades'],
        queryFn: fetchPaperTrades,
        refetchInterval: 15000 // refresh every 15 seconds
    })

    const closeTrade = useMutation({
        mutationFn: async ({ id, exitPrice }: { id: string, exitPrice: number }) => {
            const res = await axios.post(
                `http://localhost:3001/api/paper-trades/${id}/close`,
                { exitPrice }
            )
            return res.data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['paper-trades'] })
        }
    })

    const totalPnL = trades
        .filter((t: any) => t.pnl !== undefined)
        .reduce((sum: number, t: any) => sum + t.pnl, 0)

    if (isLoading) return <Typography>Loading...</Typography>

    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <Button onClick={() => navigate('/')} sx={{ mb: 2 }}>
                ← Back to Gate
            </Button>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
                <Typography variant="h5" fontWeight={700}>
                    📝 Paper Trade Journal
                </Typography>
                <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="caption" color="text.secondary">Total P&L</Typography>
                    <Typography
                        variant="h6"
                        fontWeight={700}
                        color={totalPnL >= 0 ? '#26a69a' : '#ef5350'}
                    >
                        {totalPnL >= 0 ? '+' : ''}₹{totalPnL.toFixed(2)}
                    </Typography>
                </Box>
            </Box>

            {trades.length === 0 && (
                <Alert severity="info">
                    No paper trades yet — switch to Paper mode and take a trade!
                </Alert>
            )}

            {trades.map((trade: any) => (
                <Paper key={trade.id} sx={{
                    p: 3,
                    mb: 2,
                    border: trade.status === 'OPEN'
                        ? '1px solid rgba(255,152,0,0.3)'
                        : trade.pnl >= 0
                            ? '1px solid rgba(38,166,154,0.3)'
                            : '1px solid rgba(239,83,80,0.3)'
                }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Chip
                                label={trade.direction}
                                size="small"
                                sx={{
                                    bgcolor: trade.direction === 'LONG'
                                        ? 'rgba(38,166,154,0.2)'
                                        : 'rgba(239,83,80,0.2)',
                                    color: trade.direction === 'LONG' ? '#26a69a' : '#ef5350',
                                }}
                            />
                            <Typography variant="body2" fontWeight={600}>
                                {trade.symbol}
                            </Typography>
                        </Box>
                        <Chip
                            label={trade.status}
                            size="small"
                            sx={{
                                bgcolor: trade.status === 'OPEN'
                                    ? 'rgba(255,152,0,0.2)'
                                    : 'rgba(255,255,255,0.1)',
                                color: trade.status === 'OPEN' ? '#ff9800' : 'text.secondary'
                            }}
                        />
                    </Box>

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        {[
                            { label: 'Entry', value: `₹${trade.entryPrice.toFixed(2)}`, color: '#fff' },
                            { label: 'SL', value: `₹${trade.stopLoss.toFixed(2)}`, color: '#ef5350' },
                            { label: 'Target', value: `₹${trade.target.toFixed(2)}`, color: '#26a69a' },
                            { label: 'Qty', value: trade.quantity, color: '#fff' },
                        ].map(item => (
                            <Box key={item.label} sx={{ textAlign: 'center' }}>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    {item.label}
                                </Typography>
                                <Typography variant="body2" fontWeight={700} sx={{ color: item.color }}>
                                    {item.value}
                                </Typography>
                            </Box>
                        ))}
                    </Box>

                    {/* P&L for closed trades */}
                    {trade.status === 'CLOSED' && (
                        <Box sx={{
                            p: 1.5,
                            borderRadius: 1,
                            bgcolor: trade.pnl >= 0
                                ? 'rgba(38,166,154,0.1)'
                                : 'rgba(239,83,80,0.1)',
                            textAlign: 'center',
                            mb: 1
                        }}>
                            <Typography variant="body1" fontWeight={700}
                                color={trade.pnl >= 0 ? '#26a69a' : '#ef5350'}>
                                P&L: {trade.pnl >= 0 ? '+' : ''}₹{trade.pnl.toFixed(2)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Exit: ₹{trade.exitPrice.toFixed(2)}
                            </Typography>
                        </Box>
                    )}

                    {/* Close button for open trades */}
                    {trade.status === 'OPEN' && (
                        <Button
                            fullWidth
                            variant="outlined"
                            color="error"
                            size="small"
                            onClick={() => {
                                const exitPrice = prompt('Enter exit price (NIFTY):')
                                if (exitPrice) {
                                    closeTrade.mutate({
                                        id: trade.id,
                                        exitPrice: parseFloat(exitPrice)
                                    })
                                }
                            }}
                        >
                            Close Trade
                        </Button>
                    )}

                    <Typography variant="caption" color="text.secondary">
                        {new Date(trade.timestamp).toLocaleString('en-IN')}
                    </Typography>
                </Paper>
            ))}
        </Container>
    )
}

export default JournalPage