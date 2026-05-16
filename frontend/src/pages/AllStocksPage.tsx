import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, CircularProgress,
    Card, CardContent, IconButton, Chip, Select, MenuItem, FormControl, InputLabel, TextField, Alert
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import AddIcon from '@mui/icons-material/Add';
import { useAuth } from '../auth/AuthProvider';
import { fetchWatchlist, addHotStock, removeHotStock, fetchHotStocks, type Stock } from '../services/gateApi';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import RefreshIcon from '@mui/icons-material/Refresh';

type MarketCapFilter = 'ALL' | 'LARGE_CAP' | 'MID_CAP' | 'SMALL_CAP';
type TrendFilter = 'ALL' | 'BULLISH' | 'BEARISH';
type PerformanceFilter = 'ALL' | 'GAINERS' | 'LOSERS';

const AllStocksPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [marketCapFilter, setMarketCapFilter] = useState<MarketCapFilter>('ALL');
    const [trendFilter, setTrendFilter] = useState<TrendFilter>('ALL');
    const [performanceFilter, setPerformanceFilter] = useState<PerformanceFilter>('ALL');

    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ['all-stocks'],
        queryFn: () => fetchWatchlist('ALL', 1, 500),
        refetchInterval: 60000, // Refresh every minute
    });

    const { data: hotStocks = [] } = useQuery({
        queryKey: ['hotstocks'],
        queryFn: fetchHotStocks,
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    const addMutation = useMutation({
        mutationFn: addHotStock,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['hotstocks'] });
        },
    });

    const removeMutation = useMutation({
        mutationFn: removeHotStock,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['hotstocks'] });
        },
    });

    const addToHotStocks = (stock: Stock) => {
        addMutation.mutate(stock);
    };

    const removeFromHotStocks = (symbol: string) => {
        removeMutation.mutate(symbol);
    };

    const handleRefresh = () => {
        refetch();
    };

    const watchlistData = data as { stocks: Stock[] };
    const allStocks = watchlistData?.stocks || [];

    const filteredStocks = allStocks.filter((stock) => {
        const matchesSearch = searchQuery === '' ||
            stock.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
            stock.name.toLowerCase().includes(searchQuery.toLowerCase());

        const matchesMarketCap = marketCapFilter === 'ALL' ||
            (marketCapFilter === 'LARGE_CAP' && stock.marketCap === 'LARGE_CAP') ||
            (marketCapFilter === 'MID_CAP' && stock.marketCap === 'MID_CAP') ||
            (marketCapFilter === 'SMALL_CAP' && stock.marketCap === 'SMALL_CAP');

        const matchesTrend = trendFilter === 'ALL' ||
            (trendFilter === 'BULLISH' && stock.bullish) ||
            (trendFilter === 'BEARISH' && !stock.bullish);

        const matchesPerformance = performanceFilter === 'ALL' ||
            (performanceFilter === 'GAINERS' && stock.changePercent > 0) ||
            (performanceFilter === 'LOSERS' && stock.changePercent < 0);

        return matchesSearch && matchesMarketCap && matchesTrend && matchesPerformance;
    });


    if (isLoading) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                    <CircularProgress />
                </Box>
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                    <Alert severity="error" sx={{ maxWidth: 'sm' }}>
                        Failed to load stock data. Please try again.
                    </Alert>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Button
                        variant="outlined"
                        startIcon={<ArrowBackIcon />}
                        onClick={() => navigate('/portfolio')}
                        sx={{ color: '#26a69a', borderColor: '#26a69a' }}
                    >
                        Back to Portfolio
                    </Button>
                    <Typography variant="h4" fontWeight={700}>
                        All Stocks
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 2 }}>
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

            {/* Filters */}
            <Paper sx={{ p: 3, mb: 3, bgcolor: '#141414' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                    <Box sx={{ flex: { xs: '100%', sm: '33%' } }}>
                        <TextField
                            fullWidth
                            placeholder="Search stocks..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    '& fieldset': { borderColor: 'rgba(255,255,255,0.1)' },
                                    '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.2)' },
                                },
                            }}
                        />
                    </Box>
                    <Box sx={{ flex: { xs: '100%', sm: '25%' } }}>
                        <FormControl fullWidth>
                            <InputLabel>Market Cap</InputLabel>
                            <Select
                                value={marketCapFilter}
                                label="Market Cap"
                                onChange={(e) => setMarketCapFilter(e.target.value as MarketCapFilter)}
                                sx={{
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(255,255,255,0.1)',
                                    },
                                }}
                            >
                                <MenuItem value="ALL">All</MenuItem>
                                <MenuItem value="LARGE_CAP">Large Cap</MenuItem>
                                <MenuItem value="MID_CAP">Mid Cap</MenuItem>
                                <MenuItem value="SMALL_CAP">Small Cap</MenuItem>
                            </Select>
                        </FormControl>
                    </Box>
                    <Box sx={{ flex: { xs: '100%', sm: '25%' } }}>
                        <FormControl fullWidth>
                            <InputLabel>Trend</InputLabel>
                            <Select
                                value={trendFilter}
                                label="Trend"
                                onChange={(e) => setTrendFilter(e.target.value as TrendFilter)}
                                sx={{
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(255,255,255,0.1)',
                                    },
                                }}
                            >
                                <MenuItem value="ALL">All</MenuItem>
                                <MenuItem value="BULLISH">Bullish</MenuItem>
                                <MenuItem value="BEARISH">Bearish</MenuItem>
                            </Select>
                        </FormControl>
                    </Box>
                    <Box sx={{ flex: { xs: '100%', sm: '17%' } }}>
                        <FormControl fullWidth>
                            <InputLabel>Performance</InputLabel>
                            <Select
                                value={performanceFilter}
                                label="Performance"
                                onChange={(e) => setPerformanceFilter(e.target.value as PerformanceFilter)}
                                sx={{
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(255,255,255,0.1)',
                                    },
                                }}
                            >
                                <MenuItem value="ALL">All</MenuItem>
                                <MenuItem value="GAINERS">Gainers</MenuItem>
                                <MenuItem value="LOSERS">Losers</MenuItem>
                            </Select>
                        </FormControl>
                    </Box>
                </Box>
            </Paper>

            {/* Hot Stocks Summary */}
            {hotStocks.length > 0 && (
                <Paper sx={{ p: 2, mb: 3, bgcolor: '#1a1a1a', border: '1px solid rgba(255,215,0,0.3)' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                        <Typography variant="h6" fontWeight={600} color="#ffd700">
                            Hot Stocks ({hotStocks.length})
                        </Typography>
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={() => navigate('/hotstocks')}
                            sx={{ color: '#ffd700', borderColor: '#ffd700' }}
                        >
                            View All
                        </Button>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {hotStocks.map((stock) => (
                            <Chip
                                key={stock.symbol}
                                label={stock.symbol}
                                onDelete={() => removeFromHotStocks(stock.symbol)}
                                sx={{
                                    bgcolor: 'rgba(255,215,0,0.1)',
                                    color: '#ffd700',
                                    border: '1px solid rgba(255,215,0,0.3)',
                                }}
                            />
                        ))}
                    </Box>
                </Paper>
            )}

            {/* Stock List */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {filteredStocks.length === 0 ? (
                    <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#141414' }}>
                        <Typography color="text.secondary">
                            No stocks found matching your criteria.
                        </Typography>
                    </Paper>
                ) : (
                    filteredStocks.map((stock, index) => (
                        <Card
                            key={`${stock.symbol}-${index}`}
                            sx={{
                                bgcolor: '#141414',
                                border: '1px solid rgba(255,255,255,0.08)',
                                '&:hover': {
                                    border: '1px solid rgba(255,255,255,0.15)',
                                    bgcolor: '#1a1a1a',
                                },
                            }}
                        >
                            <CardContent>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <Box sx={{ flex: 1 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
                                            <Typography variant="h6" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <IconButton
                                                size="small"
                                                onClick={() => addToHotStocks(stock)}
                                                sx={{ color: '#ffd700' }}
                                            >
                                                <AddIcon fontSize="small" />
                                            </IconButton>
                                        </Box>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                            {stock.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                            <Chip
                                                label={stock.exchange}
                                                size="small"
                                                sx={{
                                                    bgcolor: stock.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                                    color: stock.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                            <Chip
                                                label={stock.marketCap}
                                                size="small"
                                                sx={{
                                                    bgcolor: 'rgba(255,255,255,0.08)',
                                                    color: 'text.secondary',
                                                    fontSize: '0.7rem',
                                                    height: 20,
                                                }}
                                            />
                                            {stock.bullish && (
                                                <Chip
                                                    label="BULLISH"
                                                    size="small"
                                                    sx={{
                                                        bgcolor: 'rgba(38,166,154,0.15)',
                                                        color: '#26a69a',
                                                        fontSize: '0.7rem',
                                                        height: 20,
                                                    }}
                                                />
                                            )}
                                            {stock.nearATH && (
                                                <Chip
                                                    label="NEAR ATH"
                                                    size="small"
                                                    sx={{
                                                        bgcolor: 'rgba(255,215,0,0.15)',
                                                        color: '#ffd700',
                                                        fontSize: '0.7rem',
                                                        height: 20,
                                                    }}
                                                />
                                            )}
                                        </Box>
                                    </Box>
                                    <Box sx={{ textAlign: 'right', ml: 2 }}>
                                        <Typography variant="h5" fontWeight={600}>
                                            ₹{stock.price.toFixed(2)}
                                        </Typography>
                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                                            {stock.changePercent >= 0 ? (
                                                <TrendingUpIcon sx={{ color: '#26a69a', fontSize: 16 }} />
                                            ) : (
                                                <TrendingDownIcon sx={{ color: '#ef5350', fontSize: 16 }} />
                                            )}
                                            <Typography
                                                variant="body2"
                                                color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                                fontWeight={600}
                                            >
                                                {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                                            </Typography>
                                        </Box>
                                        <Typography variant="body2" color="text.secondary">
                                            ₹{stock.change.toFixed(2)}
                                        </Typography>
                                        <Button
                                            size="small"
                                            onClick={() => navigate(`/stock/${stock.symbol}`)}
                                            sx={{ color: '#26a69a', mt: 1 }}
                                        >
                                            View Details
                                        </Button>
                                    </Box>
                                </Box>
                            </CardContent>
                        </Card>
                    ))
                )}
            </Box>
        </Box>
    );
};

export default AllStocksPage;
