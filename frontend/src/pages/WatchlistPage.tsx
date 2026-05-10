import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, Chip, CircularProgress, Alert, Pagination, Dialog, DialogTitle, DialogContent, IconButton,
    ToggleButtonGroup, ToggleButton, TextField, InputAdornment, Accordion, AccordionSummary, AccordionDetails
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import FlagIcon from '@mui/icons-material/Flag';
import NewReleasesIcon from '@mui/icons-material/NewReleases';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useAuth } from '../auth/AuthProvider';
import { fetchWatchlist, type Stock, type WatchlistResponse } from '../services/gateApi';

type IndexType = 'NIFTY50' | 'NIFTY100' | 'NIFTY250' | 'NIFTY500' | 'ALL';

const WatchlistPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const [selectedIndex, setSelectedIndex] = useState<IndexType>('NIFTY50');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [hotStocks, setHotStocks] = useState<Stock[]>([]);
    const [hotStocksOpen, setHotStocksOpen] = useState(false);

    const { data = { stocks: [], pagination: { page: 1, limit: 50, totalCount: 0, totalPages: 1 }, topPerformers: { LARGE_CAP: [], MID_CAP: [], SMALL_CAP: [] }, patterns: [], athStocks: [] }, isLoading, error } = useQuery({
        queryKey: ['watchlist', selectedIndex, page],
        queryFn: () => fetchWatchlist(selectedIndex === 'ALL' ? undefined : selectedIndex, page, 50),
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    const watchlistData = data as WatchlistResponse;
    const filteredStocks = watchlistData.stocks.filter((stock: Stock) => {
        const matchesSearch = searchQuery === '' ||
            stock.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
            stock.name.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesSearch;
    });

    const handleIndexChange = (_event: React.MouseEvent<HTMLElement>, newIndex: IndexType) => {
        if (newIndex !== null) {
            setSelectedIndex(newIndex);
            setPage(1);
        }
    };

    const addToHotStocks = (stock: Stock) => {
        if (!hotStocks.find(s => s.symbol === stock.symbol)) {
            setHotStocks([...hotStocks, stock]);
        }
    };

    const removeFromHotStocks = (symbol: string) => {
        setHotStocks(hotStocks.filter(s => s.symbol !== symbol));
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

    if (error) {
        return (
            <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
                <Alert severity="error">
                    Failed to load watchlist data. {error instanceof Error ? error.message : 'Unknown error'}
                </Alert>
                <Button variant="contained" onClick={() => navigate('/')}>
                    Back to Gate
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ py: 4, px: 3, minHeight: '100vh', bgcolor: '#0a0a0a' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
                <Button onClick={() => navigate('/')}>
                    ← Back to Gate
                </Button>
                <Button startIcon={<LogoutIcon />} onClick={logout}>
                    Logout
                </Button>
            </Box>

            <Typography variant="h5" fontWeight={700} sx={{ mb: 2 }}>
                Stock Watchlist
            </Typography>

            <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', lg: 'row' } }}>
                {/* Main Content - Stock List */}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ mb: 3 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                            <ToggleButtonGroup
                                value={selectedIndex}
                                exclusive
                                onChange={handleIndexChange}
                                aria-label="index filter"
                            >
                                <ToggleButton value="NIFTY50" aria-label="Nifty 50">
                                    NIFTY 50
                                </ToggleButton>
                                <ToggleButton value="NIFTY100" aria-label="Nifty 100">
                                    NIFTY 100
                                </ToggleButton>
                                <ToggleButton value="NIFTY250" aria-label="Nifty 250">
                                    NIFTY 250
                                </ToggleButton>
                                <ToggleButton value="NIFTY500" aria-label="Nifty 500">
                                    NIFTY 500
                                </ToggleButton>
                                <ToggleButton value="ALL" aria-label="All">
                                    ALL
                                </ToggleButton>
                            </ToggleButtonGroup>
                            <Button 
                                variant="contained" 
                                startIcon={<AddIcon />}
                                onClick={() => setHotStocksOpen(true)}
                                sx={{ bgcolor: '#26a69a', '&:hover': { bgcolor: '#229a8a' } }}
                            >
                                Hot Stocks ({hotStocks.length})
                            </Button>
                        </Box>

                        <TextField
                            fullWidth
                            placeholder="Search stocks by symbol or name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{ 
                                bgcolor: '#141414',
                                '& .MuiOutlinedInput-root': {
                                    '& fieldset': {
                                        borderColor: 'rgba(255,255,255,0.1)',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: 'rgba(255,255,255,0.2)',
                                    },
                                },
                            }}
                        />
                    </Box>

                    {/* Stock List */}
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {filteredStocks.length === 0 ? (
                            <Paper sx={{ p: 4, textAlign: 'center', bgcolor: '#141414' }}>
                                <Typography color="text.secondary">
                                    No stocks found for the selected criteria.
                                </Typography>
                            </Paper>
                        ) : (
                            filteredStocks.map((stock: Stock) => (
                                <Paper 
                                    key={stock.symbol} 
                                    sx={{ 
                                        p: 3, 
                                        bgcolor: '#141414',
                                        border: '1px solid rgba(255,255,255,0.08)',
                                        '&:hover': {
                                            border: '1px solid rgba(255,255,255,0.15)',
                                        },
                                    }}
                                >
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                                        <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 33%', md: '1 1 25%' } }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                <IconButton 
                                                    size="small" 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        addToHotStocks(stock);
                                                    }}
                                                    sx={{ 
                                                        bgcolor: 'rgba(38,166,154,0.1)',
                                                        color: '#26a69a',
                                                        '&:hover': { bgcolor: 'rgba(38,166,154,0.2)' },
                                                        p: 0.5,
                                                    }}
                                                >
                                                    <AddIcon fontSize="small" />
                                                </IconButton>
                                                {stock.bullish && (
                                                    <FlagIcon sx={{ fontSize: 16, color: '#26a69a' }} />
                                                )}
                                                <Typography 
                                                    variant="h6" 
                                                    fontWeight={700}
                                                    sx={{ 
                                                        cursor: 'pointer',
                                                        '&:hover': { color: '#26a69a' },
                                                        transition: 'color 0.2s'
                                                    }}
                                                    onClick={() => navigate(`/stock/${stock.symbol}`)}
                                                >
                                                    {stock.symbol}
                                                </Typography>
                                            </Box>
                                            <Typography variant="body2" color="text.secondary">
                                                {stock.name}
                                            </Typography>
                                        </Box>

                                        <Box sx={{ flex: { xs: '1 1 50%', sm: '1 1 25%', md: '1 1 17%' } }}>
                                            <Typography variant="body1" fontWeight={600}>
                                                ₹{stock.price.toFixed(2)}
                                            </Typography>
                                        </Box>

                                        <Box sx={{ flex: { xs: '1 1 50%', sm: '1 1 25%', md: '1 1 17%' }, textAlign: { xs: 'right', sm: 'left' } }}>
                                            <Typography 
                                                variant="body1" 
                                                fontWeight={600}
                                                color={stock.change >= 0 ? '#26a69a' : '#ef5350'}
                                            >
                                                {stock.change >= 0 ? '+' : ''}₹{stock.change.toFixed(2)}
                                            </Typography>
                                            <Typography 
                                                variant="body2" 
                                                color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                            >
                                                ({stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%)
                                            </Typography>
                                        </Box>

                                        <Box sx={{ flex: { xs: '1 1 50%', sm: '1 1 17%', md: '1 1 17%' } }}>
                                            <Typography variant="body2" color="text.secondary">
                                                Vol: {(stock.volume / 1000000).toFixed(2)}M
                                            </Typography>
                                        </Box>

                                        <Box sx={{ flex: { xs: '1 1 50%', sm: '1 1 17%', md: '1 1 24%' } }}>
                                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                                <Chip 
                                                    label={stock.index} 
                                                    size="small"
                                                    sx={{ 
                                                        bgcolor: 'rgba(255,255,255,0.08)',
                                                        color: 'text.secondary',
                                                    }}
                                                />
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
                                            </Box>
                                        </Box>
                                    </Box>
                                </Paper>
                            ))
                        )}
                    </Box>

                    <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2 }}>
                        <Pagination
                            count={watchlistData.pagination.totalPages}
                            page={page}
                            onChange={(_event, newPage) => setPage(newPage)}
                            color="primary"
                            sx={{
                                '& .MuiPaginationItem-root': {
                                    color: 'text.primary',
                                },
                                '& .Mui-selected': {
                                    backgroundColor: '#26a69a',
                                    color: '#fff',
                                },
                            }}
                        />
                        <Typography variant="body2" color="text.secondary">
                            {watchlistData.pagination.totalCount} total stocks
                        </Typography>
                    </Box>
                </Box>

                {/* All-Time High Section */}
                {watchlistData.athStocks.length > 0 && (
                    <Box sx={{ width: { xs: '100%', lg: 380 }, flexShrink: 0 }}>
                        <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                <NewReleasesIcon sx={{ color: '#ff9800' }} />
                                <Typography variant="h6" fontWeight={700}>
                                    All-Time High Zone
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {watchlistData.athStocks.map((stock) => (
                                    <Box 
                                        key={stock.symbol}
                                        sx={{ 
                                            p: 2, 
                                            bgcolor: 'rgba(255,152,0,0.1)',
                                            borderRadius: 1,
                                            border: '1px solid rgba(255,152,0,0.2)',
                                            cursor: 'pointer',
                                            '&:hover': {
                                                bgcolor: 'rgba(255,152,0,0.15)',
                                            },
                                        }}
                                        onClick={() => navigate(`/stock/${stock.symbol}`)}
                                    >
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                            <Typography variant="h4" fontWeight={700}>
                                                Watchlist
                                            </Typography>
                                        </Box>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                            <Typography variant="body1" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <Chip 
                                                label="+2% ATH"
                                                size="small"
                                                sx={{ 
                                                    bgcolor: 'rgba(255,152,0,0.2)',
                                                    color: '#ff9800',
                                                    fontSize: '0.7rem',
                                                }}
                                            />
                                        </Box>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                            {stock.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Typography variant="body2" fontWeight={600}>
                                                ₹{stock.price.toFixed(2)}
                                            </Typography>
                                            <Typography 
                                                variant="body2" 
                                                color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                            >
                                                {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                                            </Typography>
                                        </Box>
                                    </Box>
                                ))}
                            </Box>
                        </Paper>
                    </Box>
                )}

                {/* Sidebar */}
                <Box sx={{ width: { xs: '100%', lg: 380 }, flexShrink: 0 }}>
                    {/* Top Performers Section */}
                    <Paper sx={{ p: 3, mb: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <TrendingUpIcon sx={{ color: '#26a69a' }} />
                            <Typography variant="h6" fontWeight={700}>
                                Top Performers
                            </Typography>
                        </Box>

                        <Accordion defaultExpanded sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}>
                            <AccordionSummary 
                                expandIcon={<ExpandMoreIcon />} 
                                sx={{ 
                                    px: 0, 
                                    minHeight: 40,
                                    '& .MuiAccordionSummary-content': { margin: '8px 0' }
                                }}
                            >
                                <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                                    Large Caps
                                </Typography>
                            </AccordionSummary>
                            <AccordionDetails sx={{ px: 0, pt: 0 }}>
                                {watchlistData.topPerformers.LARGE_CAP.map((stock) => (
                                    <Box 
                                        key={stock.symbol} 
                                        sx={{ 
                                            py: 1.5, 
                                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <Box>
                                            <Typography variant="body2" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {stock.name}
                                            </Typography>
                                        </Box>
                                        <Typography 
                                            variant="body2" 
                                            fontWeight={600}
                                            color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                        >
                                            {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                                        </Typography>
                                    </Box>
                                ))}
                            </AccordionDetails>
                        </Accordion>

                        <Accordion defaultExpanded sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}>
                            <AccordionSummary 
                                expandIcon={<ExpandMoreIcon />} 
                                sx={{ 
                                    px: 0, 
                                    minHeight: 40,
                                    '& .MuiAccordionSummary-content': { margin: '8px 0' }
                                }}
                            >
                                <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                                    Mid Caps
                                </Typography>
                            </AccordionSummary>
                            <AccordionDetails sx={{ px: 0, pt: 0 }}>
                                {watchlistData.topPerformers.MID_CAP.map((stock) => (
                                    <Box 
                                        key={stock.symbol} 
                                        sx={{ 
                                            py: 1.5, 
                                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <Box>
                                            <Typography variant="body2" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {stock.name}
                                            </Typography>
                                        </Box>
                                        <Typography 
                                            variant="body2" 
                                            fontWeight={600}
                                            color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                        >
                                            {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                                        </Typography>
                                    </Box>
                                ))}
                            </AccordionDetails>
                        </Accordion>

                        <Accordion defaultExpanded sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}>
                            <AccordionSummary 
                                expandIcon={<ExpandMoreIcon />} 
                                sx={{ 
                                    px: 0, 
                                    minHeight: 40,
                                    '& .MuiAccordionSummary-content': { margin: '8px 0' }
                                }}
                            >
                                <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                                    Small Caps
                                </Typography>
                            </AccordionSummary>
                            <AccordionDetails sx={{ px: 0, pt: 0 }}>
                                {watchlistData.topPerformers.SMALL_CAP.map((stock) => (
                                    <Box 
                                        key={stock.symbol} 
                                        sx={{ 
                                            py: 1.5, 
                                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <Box>
                                            <Typography variant="body2" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {stock.name}
                                            </Typography>
                                        </Box>
                                        <Typography 
                                            variant="body2" 
                                            fontWeight={600}
                                            color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                                        >
                                            {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                                        </Typography>
                                    </Box>
                                ))}
                            </AccordionDetails>
                        </Accordion>
                    </Paper>

                    {/* Technical Analysis Section */}
                    <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <ShowChartIcon sx={{ color: '#ff9800' }} />
                            <Typography variant="h6" fontWeight={700}>
                                Technical Analysis
                            </Typography>
                        </Box>

                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Pattern Detection
                        </Typography>

                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {watchlistData.patterns.map((pattern) => (
                                <Box 
                                    key={pattern.symbol} 
                                    sx={{ 
                                        p: 2, 
                                        bgcolor: 'rgba(255,255,255,0.04)',
                                        borderRadius: 1,
                                        border: '1px solid rgba(255,255,255,0.06)',
                                    }}
                                >
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                                        <Typography variant="body2" fontWeight={600}>
                                            {pattern.symbol}
                                        </Typography>
                                        <Chip 
                                            label={pattern.pattern.replace('_', ' ')}
                                            size="small"
                                            sx={{ 
                                                bgcolor: pattern.strength === 'STRONG' 
                                                    ? 'rgba(38,166,154,0.15)' 
                                                    : pattern.strength === 'MODERATE'
                                                        ? 'rgba(255,152,0,0.15)'
                                                        : 'rgba(239,83,80,0.15)',
                                                color: pattern.strength === 'STRONG' 
                                                    ? '#26a69a' 
                                                    : pattern.strength === 'MODERATE'
                                                        ? '#ff9800'
                                                        : '#ef5350',
                                                fontSize: '0.7rem',
                                                height: 20,
                                            }}
                                        />
                                    </Box>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                        {pattern.name}
                                    </Typography>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Typography variant="caption" color="text.secondary">
                                            ₹{pattern.currentPrice.toFixed(2)}
                                        </Typography>
                                        <Typography 
                                            variant="caption" 
                                            sx={{ 
                                                color: pattern.strength === 'STRONG' 
                                                    ? '#26a69a' 
                                                    : pattern.strength === 'MODERATE'
                                                        ? '#ff9800'
                                                        : '#ef5350',
                                                fontWeight: 600
                                            }}
                                        >
                                            {pattern.strength}
                                        </Typography>
                                    </Box>
                                </Box>
                            ))}
                        </Box>

                        {watchlistData.patterns.length === 0 && (
                            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                                No patterns detected
                            </Typography>
                        )}
                    </Paper>
                </Box>
            </Box>

            {/* Hot Stocks Modal */}
            <Dialog open={hotStocksOpen} onClose={() => setHotStocksOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="h6" fontWeight={600}>
                        Hot Stocks
                    </Typography>
                    <IconButton onClick={() => setHotStocksOpen(false)}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    {hotStocks.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                            No hot stocks added yet. Click the + button on any stock to add it here.
                        </Typography>
                    ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {hotStocks.map((stock) => (
                                <Paper 
                                    key={stock.symbol}
                                    sx={{ 
                                        p: 2, 
                                        bgcolor: '#141414',
                                        border: '1px solid rgba(255,255,255,0.08)',
                                    }}
                                >
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                            <Box>
                                                <Typography variant="h6" fontWeight={600}>
                                                    {stock.symbol}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {stock.name}
                                                </Typography>
                                            </Box>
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
                                        </Box>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                            <Typography variant="h6" fontWeight={600} color={stock.change >= 0 ? '#26a69a' : '#ef5350'}>
                                                ₹{stock.price.toFixed(2)}
                                            </Typography>
                                            <IconButton 
                                                size="small"
                                                onClick={() => removeFromHotStocks(stock.symbol)}
                                                sx={{ color: '#ef5350' }}
                                            >
                                                <DeleteIcon />
                                            </IconButton>
                                        </Box>
                                    </Box>
                                </Paper>
                            ))}
                        </Box>
                    )}
                </DialogContent>
            </Dialog>
        </Box>
    );
};

export default WatchlistPage;
