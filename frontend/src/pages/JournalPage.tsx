import { useQuery } from '@tanstack/react-query';
import {
    Container, Typography, Paper, Box,
    Button, Chip, Alert
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import { fetchPortfolio, fetchPositions } from '../services/gateApi';
import { useAuth } from '../auth/AuthProvider';

const JournalPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const { data: portfolioData } = useQuery({
        queryKey: ['portfolio'],
        queryFn: fetchPortfolio,
        refetchInterval: 30000 // refresh every 30 seconds
    });

    const { data: positionsData } = useQuery({
        queryKey: ['positions'],
        queryFn: fetchPositions,
        refetchInterval: 30000 // refresh every 30 seconds
    });

    const holdings = portfolioData?.holdings || [];
    const positions = positionsData?.positions || [];
    const metrics = portfolioData?.metrics;

    const totalInvestment = metrics?.totalInvestment || 0;
    const currentValue = metrics?.currentValue || 0;
    const totalPnL = metrics?.totalPnL || 0;
    const totalPnLPercent = metrics?.totalPnLPercent || 0;

    return (
        <Container maxWidth="md" sx={{ py: 4, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
                <Button onClick={() => navigate('/portfolio')}>
                    ← Back to Portfolio
                </Button>
                <Button startIcon={<LogoutIcon />} onClick={logout}>
                    Logout
                </Button>
            </Box>

            <Typography variant="h4" fontWeight={700} sx={{ mb: 3 }}>
                Portfolio Journal
            </Typography>

            {/* Portfolio Summary */}
            <Paper sx={{ p: 3, mb: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                    Portfolio Summary
                </Typography>
                <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            Total Investment
                        </Typography>
                        <Typography variant="h6" fontWeight={700} color="#26a69a">
                            ₹{totalInvestment.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            Current Value
                        </Typography>
                        <Typography variant="h6" fontWeight={700} color="#26a69a">
                            ₹{currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            Total P&L
                        </Typography>
                        <Typography variant="h6" fontWeight={700} color={totalPnL >= 0 ? '#26a69a' : '#ef5350'}>
                            {totalPnL >= 0 ? '+' : ''}₹{totalPnL.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            P&L %
                        </Typography>
                        <Typography variant="h6" fontWeight={700} color={totalPnLPercent >= 0 ? '#26a69a' : '#ef5350'}>
                            {totalPnLPercent >= 0 ? '+' : ''}{totalPnLPercent.toFixed(2)}%
                        </Typography>
                    </Box>
                </Box>
            </Paper>

            {/* Holdings */}
            <Typography variant="h5" fontWeight={600} sx={{ mb: 2 }}>
                Current Holdings
            </Typography>
            {holdings.length === 0 ? (
                <Alert severity="info" sx={{ mb: 3 }}>
                    No holdings found.
                </Alert>
            ) : (
                holdings.map((holding: any) => (
                    <Paper key={holding.symbol} sx={{
                        p: 3,
                        mb: 2,
                        bgcolor: '#141414',
                        border: '1px solid rgba(255,255,255,0.08)'
                    }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Typography variant="h6" fontWeight={600}>
                                    {holding.symbol}
                                </Typography>
                                <Chip
                                    label={holding.exchange}
                                    size="small"
                                    sx={{
                                        bgcolor: holding.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                        color: holding.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                    }}
                                />
                            </Box>
                            <Typography variant="body2" color="text.secondary">
                                {holding.name}
                            </Typography>
                        </Box>

                        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 2 }}>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Quantity
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    {holding.quantity}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Avg Price
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{holding.avgPrice.toFixed(2)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Current Price
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{holding.currentPrice.toFixed(2)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Investment
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{holding.investment.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Current Value
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{holding.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    P&L
                                </Typography>
                                <Typography variant="body1" fontWeight={600} color={holding.pnl >= 0 ? '#26a69a' : '#ef5350'}>
                                    {holding.pnl >= 0 ? '+' : ''}₹{holding.pnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                    ({holding.pnl >= 0 ? '+' : ''}{holding.pnlPercent.toFixed(2)}%)
                                </Typography>
                            </Box>
                        </Box>

                        <Typography variant="caption" color="text.secondary">
                            Sector: {holding.sector}
                        </Typography>
                    </Paper>
                ))
            )}

            {/* Open Positions */}
            <Typography variant="h5" fontWeight={600} sx={{ mb: 2, mt: 3 }}>
                Open Positions
            </Typography>
            {positions.length === 0 ? (
                <Alert severity="info">
                    No open positions found.
                </Alert>
            ) : (
                positions.map((position: any) => (
                    <Paper key={position.symbol} sx={{
                        p: 3,
                        mb: 2,
                        bgcolor: '#141414',
                        border: '1px solid rgba(255,255,255,0.08)'
                    }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Typography variant="h6" fontWeight={600}>
                                    {position.symbol}
                                </Typography>
                                <Chip
                                    label={position.exchange}
                                    size="small"
                                    sx={{
                                        bgcolor: position.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                        color: position.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                    }}
                                />
                            </Box>
                            <Typography variant="body2" color="text.secondary">
                                {position.name}
                            </Typography>
                        </Box>

                        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 2 }}>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Quantity
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    {position.quantity}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Buy Price
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{position.buyPrice.toFixed(2)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Current Price
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    ₹{position.currentPrice.toFixed(2)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    P&L
                                </Typography>
                                <Typography variant="body1" fontWeight={600} color={position.pnl >= 0 ? '#26a69a' : '#ef5350'}>
                                    {position.pnl >= 0 ? '+' : ''}₹{position.pnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                    ({position.pnl >= 0 ? '+' : ''}{position.pnlPercent.toFixed(2)}%)
                                </Typography>
                            </Box>
                        </Box>

                        <Typography variant="caption" color="text.secondary">
                            Product Type: {position.productType}
                        </Typography>
                    </Paper>
                ))
            )}
        </Container>
    )
}

export default JournalPage
