import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, Chip, Divider,
    CircularProgress, Alert, Tabs, Tab
} from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import { useAuth } from '../auth/AuthProvider';
import { api } from '../services/gateApi';
import { createChart, CandlestickSeries } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, CandlestickData } from 'lightweight-charts';

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div role="tabpanel" hidden={value !== index} {...other}>
            {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
        </div>
    );
}

const StockDetailPage = () => {
    const navigate = useNavigate();
    const { symbol } = useParams<{ symbol: string }>();
    const { logout } = useAuth();
    const [tabValue, setTabValue] = useState(0);
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);

    const { data: stockData, isLoading, error } = useQuery({
        queryKey: ['stockDetail', symbol],
        queryFn: () => api.get(`/api/stock/${symbol}`).then(res => res.data),
        enabled: !!symbol,
    });

    useEffect(() => {
        if (!stockData?.stock?.weeklyData || tabValue !== 0) return;

        const container = chartContainerRef.current;
        if (!container) return;

        // Clean up existing chart
        if (chartRef.current) {
            chartRef.current.remove();
            chartRef.current = null;
        }

        // Create new chart
        const chart = createChart(container, {
            layout: {
                background: { color: '#141414' },
                textColor: '#9ca3af',
            },
            grid: {
                vertLines: { color: 'rgba(255,255,255,0.1)' },
                horzLines: { color: 'rgba(255,255,255,0.1)' },
            },
            crosshair: {
                mode: 1,
            },
            rightPriceScale: {
                borderColor: 'rgba(255,255,255,0.1)',
            },
            timeScale: {
                borderColor: 'rgba(255,255,255,0.1)',
                timeVisible: true,
                secondsVisible: false,
            },
        });

        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
        });

        candlestickSeries.setData(stockData.stock.weeklyData as CandlestickData[]);

        chart.timeScale().fitContent();

        chartRef.current = chart;
        seriesRef.current = candlestickSeries;

        return () => {
            if (chartRef.current) {
                chartRef.current.remove();
                chartRef.current = null;
            }
        };
    }, [stockData, tabValue]);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setTabValue(newValue);
    };

    if (isLoading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
                <CircularProgress />
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ p: 4 }}>
                <Alert severity="error">
                    Failed to load stock details. {error instanceof Error ? error.message : 'Unknown error'}
                </Alert>
                <Button variant="contained" onClick={() => navigate('/watchlist')} sx={{ mt: 2 }}>
                    Back to Watchlist
                </Button>
            </Box>
        );
    }

    if (!stockData) {
        return (
            <Box sx={{ p: 4 }}>
                <Alert severity="warning">Stock not found</Alert>
                <Button variant="contained" onClick={() => navigate('/watchlist')} sx={{ mt: 2 }}>
                    Back to Watchlist
                </Button>
            </Box>
        );
    }

    const stock = stockData.stock;

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#0a0a0a', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 2, bgcolor: '#141414', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <Button onClick={() => navigate('/watchlist')} startIcon={<ArrowBackIcon />}>
                    Back to Watchlist
                </Button>
                <Button startIcon={<LogoutIcon />} onClick={logout}>
                    Logout
                </Button>
            </Box>

            {/* Header */}
            <Box sx={{ p: 3, pb: 2 }}>
                <Typography variant="h4" fontWeight={700} sx={{ mb: 1 }}>
                    {stock.symbol}
                </Typography>
                <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
                    {stock.name}
                </Typography>
                <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="h3" fontWeight={700}>
                        ₹{stock.price.toFixed(2)}
                    </Typography>
                    <Box>
                        <Typography 
                            variant="h5" 
                            fontWeight={600}
                            color={stock.change >= 0 ? '#26a69a' : '#ef5350'}
                        >
                            {stock.change >= 0 ? '+' : ''}₹{stock.change.toFixed(2)}
                        </Typography>
                        <Typography 
                            variant="body1" 
                            color={stock.changePercent >= 0 ? '#26a69a' : '#ef5350'}
                        >
                            ({stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%)
                        </Typography>
                    </Box>
                    <Chip label={stock.marketCap} size="small" sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />
                    <Chip label={stock.index} size="small" sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />
                </Box>
            </Box>

            {/* Tabs */}
            <Box sx={{ px: 3, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                <Tabs value={tabValue} onChange={handleTabChange}>
                    <Tab label="Chart" />
                    <Tab label="Technical Analysis" />
                    <Tab label="Fundamental Analysis" />
                </Tabs>
            </Box>

            {/* Chart Tab */}
            <TabPanel value={tabValue} index={0}>
                <Box sx={{ p: 3, flex: 1 }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                        Weekly Chart
                    </Typography>
                    <Box 
                        ref={chartContainerRef}
                        sx={{ 
                            height: '60vh', 
                            bgcolor: '#141414', 
                            border: '1px solid rgba(255,255,255,0.08)', 
                            borderRadius: 1 
                        }}
                    />
                </Box>
            </TabPanel>

            {/* Technical Analysis Tab */}
            <TabPanel value={tabValue} index={1}>
                <Box sx={{ p: 3, flex: 1 }}>
                    <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
                        <Box sx={{ flex: 1 }}>
                            <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)', height: '100%' }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                    <ShowChartIcon sx={{ color: '#ff9800' }} />
                                    <Typography variant="h6" fontWeight={600}>
                                        Technical Indicators
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    {[
                                        { label: 'RSI (14)', value: stock.technical?.rsi || 65, signal: 'Neutral' },
                                        { label: 'MACD', value: stock.technical?.macd || 12.5, signal: 'Bullish' },
                                        { label: 'EMA (20)', value: stock.technical?.ema20 || 2450, signal: 'Above' },
                                        { label: 'Support', value: stock.technical?.support || 2350, signal: '' },
                                        { label: 'Resistance', value: stock.technical?.resistance || 2550, signal: '' },
                                    ].map((indicator) => (
                                        <Box key={indicator.label} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                            <Typography variant="body2" color="text.secondary">
                                                {indicator.label}
                                            </Typography>
                                            <Box sx={{ display: 'flex', gap: 2 }}>
                                                <Typography variant="body2" fontWeight={600}>
                                                    {typeof indicator.value === 'number' ? indicator.value.toFixed(2) : indicator.value}
                                                </Typography>
                                                {indicator.signal && (
                                                    <Chip 
                                                        label={indicator.signal} 
                                                        size="small" 
                                                        sx={{ 
                                                            bgcolor: indicator.signal === 'Bullish' || indicator.signal === 'Above' 
                                                                ? 'rgba(38,166,154,0.15)' 
                                                                : indicator.signal === 'Bearish' || indicator.signal === 'Below'
                                                                    ? 'rgba(239,83,80,0.15)'
                                                                    : 'rgba(255,152,0,0.15)',
                                                            color: indicator.signal === 'Bullish' || indicator.signal === 'Above' 
                                                                ? '#26a69a' 
                                                                : indicator.signal === 'Bearish' || indicator.signal === 'Below'
                                                                    ? '#ef5350'
                                                                    : '#ff9800',
                                                            fontSize: '0.7rem',
                                                            height: 20,
                                                        }}
                                                    />
                                                )}
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Paper>
                        </Box>
                        <Box sx={{ flex: 1 }}>
                            <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)', height: '100%' }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                    <TrendingUpIcon sx={{ color: '#26a69a' }} />
                                    <Typography variant="h6" fontWeight={600}>
                                        Pattern Detection
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    {stock.technical?.patterns?.map((pattern: any) => (
                                        <Box 
                                            key={pattern.type}
                                            sx={{ 
                                                p: 2, 
                                                bgcolor: 'rgba(255,255,255,0.04)',
                                                borderRadius: 1,
                                                border: '1px solid rgba(255,255,255,0.06)',
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                                <Typography variant="body1" fontWeight={600}>
                                                    {pattern.type}
                                                </Typography>
                                                <Chip 
                                                    label={pattern.strength}
                                                    size="small"
                                                    sx={{ 
                                                        bgcolor: pattern.strength === 'Strong' 
                                                            ? 'rgba(38,166,154,0.15)' 
                                                            : pattern.strength === 'Moderate'
                                                                ? 'rgba(255,152,0,0.15)'
                                                                : 'rgba(239,83,80,0.15)',
                                                        color: pattern.strength === 'Strong' 
                                                            ? '#26a69a' 
                                                            : pattern.strength === 'Moderate'
                                                                ? '#ff9800'
                                                                : '#ef5350',
                                                    }}
                                                />
                                            </Box>
                                            <Typography variant="caption" color="text.secondary">
                                                {pattern.description}
                                            </Typography>
                                        </Box>
                                    )) || (
                                        <Typography variant="body2" color="text.secondary">
                                            No patterns detected
                                        </Typography>
                                    )}
                                </Box>
                            </Paper>
                        </Box>
                    </Box>
                </Box>
            </TabPanel>

            {/* Fundamental Analysis Tab */}
            <TabPanel value={tabValue} index={2}>
                <Box sx={{ p: 3, flex: 1 }}>
                    <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
                        <Box sx={{ flex: 1 }}>
                            <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                                    Key Metrics
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    {[
                                        { label: 'Market Cap', value: `₹${(stock.fundamental?.marketCap / 100000).toFixed(2)} Cr` },
                                        { label: 'P/E Ratio', value: stock.fundamental?.pe || 24.5 },
                                        { label: 'P/B Ratio', value: stock.fundamental?.pb || 3.2 },
                                        { label: 'Dividend Yield', value: `${stock.fundamental?.dividendYield || 1.2}%` },
                                        { label: 'ROE', value: `${stock.fundamental?.roe || 18.5}%` },
                                        { label: 'Debt/Equity', value: stock.fundamental?.debtEquity || 0.3 },
                                        { label: 'EPS (TTM)', value: `₹${stock.fundamental?.eps || 95.5}` },
                                    ].map((metric) => (
                                        <Box key={metric.label} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                            <Typography variant="body2" color="text.secondary">
                                                {metric.label}
                                            </Typography>
                                            <Typography variant="body2" fontWeight={600}>
                                                {metric.value}
                                            </Typography>
                                        </Box>
                                    ))}
                                </Box>
                            </Paper>
                        </Box>
                        <Box sx={{ flex: 1 }}>
                            <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                                    Company Overview
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                                    {stock.fundamental?.description || stock.name + ' is a leading company in its sector with strong market presence and consistent performance. The company has shown steady growth over the years and maintains a healthy financial position.'}
                                </Typography>
                                <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.1)' }} />
                                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                                    Sector & Industry
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                    <Chip label={stock.fundamental?.sector || 'Technology'} sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />
                                    <Chip label={stock.fundamental?.industry || 'Software'} sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />
                                </Box>
                            </Paper>
                        </Box>
                    </Box>
                </Box>
            </TabPanel>

            {/* Buy Button Section */}
            <Box sx={{ p: 3, bgcolor: '#141414', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                    <Box>
                        <Typography variant="h6" fontWeight={600}>
                            Buy {stock.symbol}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Current price: ₹{stock.price.toFixed(2)}
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                            Quantity:
                        </Typography>
                        <input 
                            type="number" 
                            defaultValue={1} 
                            min={1}
                            style={{ 
                                padding: '8px 12px', 
                                borderRadius: '4px', 
                                border: '1px solid rgba(255,255,255,0.2)', 
                                backgroundColor: '#0a0a0a', 
                                color: '#fff',
                                width: '80px'
                            }}
                        />
                        <Button 
                            variant="contained" 
                            startIcon={<ShoppingCartIcon />}
                            sx={{ 
                                bgcolor: '#26a69a',
                                '&:hover': { bgcolor: '#229a8a' }
                            }}
                        >
                            Buy Now
                        </Button>
                    </Box>
                </Box>
            </Box>
        </Box>
    );
};

export default StockDetailPage;
