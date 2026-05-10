import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, Chip, CircularProgress, Alert,
    Card, CardContent, TextField, Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useAuth } from '../auth/AuthProvider';
import { fetchPortfolio, fetchPositions, sellStock } from '../services/gateApi';

interface Holding {
    symbol: string;
    name: string;
    quantity: number;
    avgPrice: number;
    currentPrice: number;
    investment: number;
    currentValue: number;
    pnl: number;
    pnlPercent: number;
    exchange: string;
    sector: string;
}

interface Position {
    symbol: string;
    name: string;
    quantity: number;
    buyPrice: number;
    currentPrice: number;
    pnl: number;
    pnlPercent: number;
    exchange: string;
    productType: string;
    buyType: string;
    sellType: string;
}

const PortfolioPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const [activeTab, setActiveTab] = useState<'holdings' | 'positions'>('holdings');
    const [sellDialogOpen, setSellDialogOpen] = useState(false);
    const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);
    const [sellQuantity, setSellQuantity] = useState(1);
    const queryClient = useQueryClient();

    const { data: portfolioData, isLoading: portfolioLoading, error: portfolioError, refetch: refetchPortfolio } = useQuery({
        queryKey: ['portfolio'],
        queryFn: fetchPortfolio,
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    const { data: positionsData, isLoading: positionsLoading, error: positionsError, refetch: refetchPositions } = useQuery({
        queryKey: ['positions'],
        queryFn: fetchPositions,
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    const sellMutation = useMutation({
        mutationFn: () => sellStock(selectedHolding!.symbol, sellQuantity, selectedHolding!.currentPrice),
        onSuccess: () => {
            alert('Sell order placed successfully!');
            setSellDialogOpen(false);
            setSelectedHolding(null);
            setSellQuantity(1);
            queryClient.invalidateQueries({ queryKey: ['portfolio'] });
            queryClient.invalidateQueries({ queryKey: ['positions'] });
        },
        onError: (error) => {
            alert(`Failed to place sell order: ${error instanceof Error ? error.message : 'Unknown error'}`);
        },
    });

    const handleRefresh = () => {
        refetchPortfolio();
        refetchPositions();
    };

    if (portfolioLoading || positionsLoading) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                    <CircularProgress />
                </Box>
            </Box>
        );
    }

    if (portfolioError || positionsError) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                    <Alert severity="error" sx={{ maxWidth: 'sm' }}>
                        Failed to load portfolio data. Please try again.
                    </Alert>
                </Box>
            </Box>
        );
    }

    const holdings = portfolioData?.holdings || [];
    const positions = positionsData?.positions || [];
    const metrics = portfolioData?.metrics;

    return (
        <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h4" fontWeight={700}>
                    Portfolio
                </Typography>
                <Box sx={{ display: 'flex', gap: 2 }}>
                    <Button
                        variant="outlined"
                        onClick={() => navigate('/allstocks')}
                        sx={{ color: '#26a69a', borderColor: '#26a69a' }}
                    >
                        All Stocks
                    </Button>
                    <Button
                        variant="outlined"
                        onClick={() => navigate('/hotstocks')}
                        sx={{ color: '#ffd700', borderColor: '#ffd700' }}
                    >
                        Hot Stocks
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<RefreshIcon />}
                        onClick={handleRefresh}
                        sx={{ color: '#26a69a', borderColor: '#26a69a' }}
                    >
                        Refresh
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<LogoutIcon />}
                        onClick={logout}
                        sx={{ color: '#ef5350', borderColor: '#ef5350' }}
                    >
                        Logout
                    </Button>
                </Box>
            </Box>

            {/* Portfolio Metrics */}
            {metrics && (
                <Paper sx={{ p: 3, mb: 3, bgcolor: '#141414' }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                        Portfolio Overview
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                        <Box sx={{ flex: { xs: '100%', sm: '50%', md: '25%' } }}>
                            <Card sx={{ bgcolor: '#1a1a1a' }}>
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                        Total Investment
                                    </Typography>
                                    <Typography variant="h5" fontWeight={600} color="#26a69a">
                                        ₹{metrics.totalInvestment.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Box>
                        <Box sx={{ flex: { xs: '100%', sm: '50%', md: '25%' } }}>
                            <Card sx={{ bgcolor: '#1a1a1a' }}>
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                        Current Value
                                    </Typography>
                                    <Typography variant="h5" fontWeight={600} color="#26a69a">
                                        ₹{metrics.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Box>
                        <Box sx={{ flex: { xs: '100%', sm: '50%', md: '25%' } }}>
                            <Card sx={{ bgcolor: '#1a1a1a' }}>
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                        Total P&L
                                    </Typography>
                                    <Typography variant="h5" fontWeight={600} color={metrics.totalPnL >= 0 ? '#26a69a' : '#ef5350'}>
                                        ₹{Math.abs(metrics.totalPnL).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                        {metrics.totalPnL >= 0 ? ' Profit' : ' Loss'}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Box>
                        <Box sx={{ flex: { xs: '100%', sm: '50%', md: '25%' } }}>
                            <Card sx={{ bgcolor: '#1a1a1a' }}>
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                        P&L %
                                    </Typography>
                                    <Typography variant="h5" fontWeight={600} color={metrics.totalPnLPercent >= 0 ? '#26a69a' : '#ef5350'}>
                                        {metrics.totalPnLPercent >= 0 ? '+' : ''}{metrics.totalPnLPercent.toFixed(2)}%
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Box>
                        <Box sx={{ flex: { xs: '100%', sm: '50%', md: '25%' } }}>
                            <Card sx={{ bgcolor: '#1a1a1a' }}>
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                        Holdings Count
                                    </Typography>
                                    <Typography variant="h5" fontWeight={600} color="#26a69a">
                                        {metrics.holdingsCount}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Box>
                    </Box>
                </Paper>
            )}

            {/* Tabs */}
            <Box sx={{ mb: 3 }}>
                <Box sx={{ display: 'flex', gap: 2 }}>
                    <Button
                        variant={activeTab === 'holdings' ? 'contained' : 'outlined'}
                        onClick={() => setActiveTab('holdings')}
                        sx={{ 
                            bgcolor: activeTab === 'holdings' ? '#26a69a' : 'transparent',
                            color: activeTab === 'holdings' ? 'white' : '#26a69a',
                            borderColor: '#26a69a'
                        }}
                    >
                        Holdings ({holdings.length})
                    </Button>
                    <Button
                        variant={activeTab === 'positions' ? 'contained' : 'outlined'}
                        onClick={() => setActiveTab('positions')}
                        sx={{ 
                            bgcolor: activeTab === 'positions' ? '#26a69a' : 'transparent',
                            color: activeTab === 'positions' ? 'white' : '#26a69a',
                            borderColor: '#26a69a'
                        }}
                    >
                        Open Positions ({positions.length})
                    </Button>
                </Box>
            </Box>

            {/* Holdings Tab */}
            {activeTab === 'holdings' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {holdings.length === 0 ? (
                        <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#141414' }}>
                            <Typography color="text.secondary">
                                No holdings found. Your portfolio might be empty or there might be an issue fetching data.
                            </Typography>
                        </Paper>
                    ) : (
                        holdings.map((holding: Holding, index: number) => (
                            <Paper 
                                key={`${holding.symbol}-${index}`}
                                sx={{ 
                                    p: 3, 
                                    bgcolor: '#141414',
                                    border: '1px solid rgba(255,255,255,0.08)',
                                    '&:hover': {
                                        border: '1px solid rgba(255,255,255,0.15)',
                                    },
                                }}
                            >
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                                    <Box>
                                        <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                                            {holding.symbol}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {holding.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                                            <Chip 
                                                label={holding.exchange}
                                                size="small"
                                                sx={{ 
                                                    bgcolor: holding.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                                    color: holding.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                            <Chip 
                                                label={holding.sector}
                                                size="small"
                                                sx={{ 
                                                    bgcolor: 'rgba(255,255,255,0.08)',
                                                    color: 'text.secondary',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                        </Box>
                                    </Box>
                                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                        <Button
                                            size="small"
                                            onClick={() => navigate(`/stock/${holding.symbol}`)}
                                            sx={{ color: '#26a69a' }}
                                        >
                                            View Details
                                        </Button>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            onClick={() => {
                                                setSelectedHolding(holding);
                                                setSellQuantity(holding.quantity);
                                                setSellDialogOpen(true);
                                            }}
                                            sx={{ 
                                                color: '#ef5350',
                                                borderColor: '#ef5350',
                                                '&:hover': { 
                                                    borderColor: '#d32f2f',
                                                    bgcolor: 'rgba(239,83,80,0.05)'
                                                }
                                            }}
                                        >
                                            Sell
                                        </Button>
                                    </Box>
                                </Box>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }}>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Quantity
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            {holding.quantity}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Avg Price
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{holding.avgPrice.toFixed(2)}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Current Price
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{holding.currentPrice.toFixed(2)}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Investment
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{holding.investment.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Current Value
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{holding.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            P&L
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600} color={holding.pnl >= 0 ? '#26a69a' : '#ef5350'}>
                                            ₹{Math.abs(holding.pnl).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                            ({holding.pnl >= 0 ? '+' : ''}{holding.pnlPercent.toFixed(2)}%)
                                        </Typography>
                                    </Box>
                                </Box>
                            </Paper>
                        ))
                    )}
                </Box>
            )}

            {/* Positions Tab */}
            {activeTab === 'positions' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {positions.length === 0 ? (
                        <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#141414' }}>
                            <Typography color="text.secondary">
                                No open positions found.
                            </Typography>
                        </Paper>
                    ) : (
                        positions.map((position: Position, index: number) => (
                            <Paper 
                                key={`${position.symbol}-${index}`}
                                sx={{ 
                                    p: 3, 
                                    bgcolor: '#141414',
                                    border: '1px solid rgba(255,255,255,0.08)',
                                    '&:hover': {
                                        border: '1px solid rgba(255,255,255,0.15)',
                                    },
                                }}
                            >
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                                    <Box>
                                        <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                                            {position.symbol}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {position.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                                            <Chip 
                                                label={position.exchange}
                                                size="small"
                                                sx={{ 
                                                    bgcolor: position.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                                    color: position.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                            <Chip 
                                                label={position.productType}
                                                size="small"
                                                sx={{ 
                                                    bgcolor: 'rgba(255,255,255,0.08)',
                                                    color: 'text.secondary',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                        </Box>
                                    </Box>
                                    <Box sx={{ textAlign: 'right' }}>
                                        <Button
                                            size="small"
                                            onClick={() => navigate(`/stock/${position.symbol}`)}
                                            sx={{ color: '#26a69a' }}
                                        >
                                            View Details
                                        </Button>
                                    </Box>
                                </Box>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }}>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Quantity
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            {position.quantity}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Buy Price
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{position.buyPrice.toFixed(2)}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Current Price
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            ₹{position.currentPrice.toFixed(2)}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            P&L
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600} color={position.pnl >= 0 ? '#26a69a' : '#ef5350'}>
                                            ₹{Math.abs(position.pnl).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                            ({position.pnl >= 0 ? '+' : ''}{position.pnlPercent.toFixed(2)}%)
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Buy Type
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            {position.buyType || 'N/A'}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ flex: { xs: '100%', sm: '50%' } }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Sell Type
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600}>
                                            {position.sellType || 'N/A'}
                                        </Typography>
                                    </Box>
                                </Box>
                            </Paper>
                        ))
                    )}
                </Box>
            )}

            {/* Sell Dialog */}
            <Dialog open={sellDialogOpen} onClose={() => setSellDialogOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle>Sell Holdings</DialogTitle>
                <DialogContent>
                    {selectedHolding && (
                        <Box sx={{ mt: 2 }}>
                            <Typography variant="body1" sx={{ mb: 2 }}>
                                Selling <strong>{selectedHolding.symbol}</strong> ({selectedHolding.name})
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Current Price: ₹{selectedHolding.currentPrice.toFixed(2)}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                Available Quantity: {selectedHolding.quantity}
                            </Typography>
                            <TextField
                                fullWidth
                                label="Quantity to Sell"
                                type="number"
                                value={sellQuantity}
                                onChange={(e) => setSellQuantity(Math.min(selectedHolding.quantity, Math.max(1, parseInt(e.target.value) || 1)))}
                                inputProps={{ min: 1, max: selectedHolding.quantity }}
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        '& fieldset': { borderColor: 'rgba(255,255,255,0.2)' },
                                        '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.3)' },
                                    },
                                    '& .MuiOutlinedInput-input': {
                                        color: '#fff',
                                    },
                                }}
                            />
                            <Typography variant="body2" sx={{ mt: 2 }}>
                                Estimated Value: ₹{(sellQuantity * selectedHolding.currentPrice).toFixed(2)}
                            </Typography>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSellDialogOpen(false)} sx={{ color: '#a0a0a0' }}>
                        Cancel
                    </Button>
                    <Button 
                        onClick={() => sellMutation.mutate()} 
                        disabled={sellMutation.isPending}
                        variant="contained"
                        sx={{ 
                            bgcolor: '#ef5350',
                            '&:hover': { bgcolor: '#d32f2f' },
                            '&:disabled': { bgcolor: 'rgba(239,83,80,0.5)' }
                        }}
                    >
                        {sellMutation.isPending ? 'Selling...' : 'Sell'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    )
}

export default PortfolioPage;
