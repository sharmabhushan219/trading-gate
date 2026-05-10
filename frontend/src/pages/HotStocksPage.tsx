import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, CircularProgress,
    Card, CardContent, IconButton
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteIcon from '@mui/icons-material/Delete';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import { useAuth } from '../auth/AuthProvider';
import { fetchHotStocks, removeHotStock, clearAllHotStocks } from '../services/gateApi';

const HotStocksPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const queryClient = useQueryClient();

    const { data: hotStocks = [], isLoading } = useQuery({
        queryKey: ['hotstocks'],
        queryFn: fetchHotStocks,
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    const removeMutation = useMutation({
        mutationFn: removeHotStock,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['hotstocks'] });
        },
    });

    const clearAllMutation = useMutation({
        mutationFn: clearAllHotStocks,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['hotstocks'] });
        },
    });

    const handleRemoveStock = (symbol: string) => {
        removeMutation.mutate(symbol);
    };

    const handleClearAll = () => {
        clearAllMutation.mutate();
    };

    if (isLoading) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                    <CircularProgress />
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
                        🔥 Hot Stocks
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 2 }}>
                    <Button
                        variant="outlined"
                        onClick={handleClearAll}
                        disabled={hotStocks.length === 0}
                        sx={{ color: '#ef5350', borderColor: '#ef5350' }}
                    >
                        Clear All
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

            {/* Hot Stocks List */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {hotStocks.length === 0 ? (
                    <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#141414' }}>
                        <Typography color="text.secondary">
                            No hot stocks added yet. Go to the All Stocks page and click the + button to add stocks to your watchlist.
                        </Typography>
                        <Button
                            variant="contained"
                            onClick={() => navigate('/allstocks')}
                            sx={{ mt: 2, bgcolor: '#26a69a', '&:hover': { bgcolor: '#1e8e8e' } }}
                        >
                            Browse All Stocks
                        </Button>
                    </Paper>
                ) : (
                    hotStocks.map((stock, index) => (
                        <Card
                            key={`${stock.symbol}-${index}`}
                            sx={{
                                bgcolor: '#141414',
                                border: '1px solid rgba(255,215,0,0.2)',
                                '&:hover': {
                                    border: '1px solid rgba(255,215,0,0.4)',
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
                                                onClick={() => handleRemoveStock(stock.symbol)}
                                                sx={{ color: '#ef5350' }}
                                            >
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </Box>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                            {stock.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                            <Box
                                                sx={{
                                                    px: 1,
                                                    py: 0.5,
                                                    borderRadius: 1,
                                                    bgcolor: stock.exchange === 'NSE' ? 'rgba(38,166,154,0.15)' : 'rgba(255,152,0,0.15)',
                                                    color: stock.exchange === 'NSE' ? '#26a69a' : '#ff9800',
                                                    fontSize: '0.7rem',
                                                }}
                                            >
                                                {stock.exchange}
                                            </Box>
                                            <Box
                                                sx={{
                                                    px: 1,
                                                    py: 0.5,
                                                    borderRadius: 1,
                                                    bgcolor: 'rgba(255,255,255,0.08)',
                                                    color: 'text.secondary',
                                                    fontSize: '0.7rem',
                                                }}
                                            >
                                                {stock.marketCap}
                                            </Box>
                                            {stock.bullish && (
                                                <Box
                                                    sx={{
                                                        px: 1,
                                                        py: 0.5,
                                                        borderRadius: 1,
                                                        bgcolor: 'rgba(38,166,154,0.15)',
                                                        color: '#26a69a',
                                                        fontSize: '0.7rem',
                                                    }}
                                                >
                                                    BULLISH
                                                </Box>
                                            )}
                                            {stock.nearATH && (
                                                <Box
                                                    sx={{
                                                        px: 1,
                                                        py: 0.5,
                                                        borderRadius: 1,
                                                        bgcolor: 'rgba(255,215,0,0.15)',
                                                        color: '#ffd700',
                                                        fontSize: '0.7rem',
                                                    }}
                                                >
                                                    NEAR ATH
                                                </Box>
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

export default HotStocksPage;
