import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    Box, Typography, Button, Paper, Chip, CircularProgress,
    Alert, Tabs, Tab, Accordion, AccordionSummary, AccordionDetails
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import PersonIcon from '@mui/icons-material/Person';
import { useAuth } from '../auth/AuthProvider';
import { api } from '../services/gateApi';

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`simple-tabpanel-${index}`}
            aria-labelledby={`simple-tab-${index}`}
            {...other}
        >
            {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
        </div>
    );
}

const BigMoneyPage = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const [tabValue, setTabValue] = useState(0);

    const { data, isLoading, error } = useQuery({
        queryKey: ['bigMoney'],
        queryFn: () => api.get('/api/bigmoney').then(res => res.data),
    });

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
            <Box sx={{ p: 3 }}>
                <Alert severity="error">
                    Failed to load big money data. {error instanceof Error ? error.message : 'Unknown error'}
                </Alert>
                <Button variant="contained" onClick={() => navigate('/')} sx={{ mt: 2 }}>
                    Back to Gate
                </Button>
            </Box>
        );
    }

    const { moneyFlow, bigInvestors, mostBoughtStocks } = data;

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#0a0a0a', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 2, bgcolor: '#141414', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <Button onClick={() => navigate('/')} startIcon={<ArrowBackIcon />}>
                    Back to Gate
                </Button>
                <Button startIcon={<LogoutIcon />} onClick={logout}>
                    Logout
                </Button>
            </Box>

            <Box sx={{ p: 3 }}>
                <Typography variant="h4" fontWeight={700} sx={{ mb: 1 }}>
                    Big Money Tracker
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    Track where institutional investors and big players are deploying their capital
                </Typography>

                <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', lg: 'row' } }}>
                    {/* Main Content */}
                    <Box sx={{ flex: 1 }}>
                        <Tabs value={tabValue} onChange={handleTabChange} sx={{ borderBottom: '1px solid rgba(255,255,255,0.1)', mb: 3 }}>
                            <Tab label="Money Flow" />
                            <Tab label="Investor Portfolios" />
                            <Tab label="Recent Buys" />
                        </Tabs>

                        {/* Money Flow Tab */}
                        <TabPanel value={tabValue} index={0}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 2 }}>
                                {moneyFlow.map((sector: any) => (
                                    <Paper 
                                        key={sector.sector}
                                        sx={{ 
                                            p: 3, 
                                            bgcolor: '#141414', 
                                            border: '1px solid rgba(255,255,255,0.08)',
                                            borderLeft: `4px solid ${sector.trend === 'bullish' ? '#26a69a' : sector.trend === 'bearish' ? '#ef5350' : '#ff9800'}`,
                                        }}
                                    >
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                                            <Typography variant="h6" fontWeight={600}>
                                                {sector.sector}
                                            </Typography>
                                            {sector.trend === 'bullish' && <TrendingUpIcon sx={{ color: '#26a69a' }} />}
                                            {sector.trend === 'bearish' && <TrendingDownIcon sx={{ color: '#ef5350' }} />}
                                        </Box>
                                        <Typography variant="h4" fontWeight={700} sx={{ mb: 1 }}>
                                            ₹{(sector.flow).toFixed(0)} Cr
                                        </Typography>
                                        <Typography 
                                            variant="body1" 
                                            color={sector.change >= 0 ? '#26a69a' : '#ef5350'}
                                            fontWeight={600}
                                        >
                                            {sector.change >= 0 ? '+' : ''}{sector.change.toFixed(1)}%
                                        </Typography>
                                    </Paper>
                                ))}
                            </Box>
                        </TabPanel>

                        {/* Investor Portfolios Tab */}
                        <TabPanel value={tabValue} index={1}>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {bigInvestors.map((investor: any, index: number) => (
                                    <Accordion key={index} sx={{ bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
                                                {investor.type === 'Institutional Investor' ? (
                                                    <AccountBalanceIcon sx={{ color: '#26a69a' }} />
                                                ) : (
                                                    <PersonIcon sx={{ color: '#ff9800' }} />
                                                )}
                                                <Box sx={{ flex: 1 }}>
                                                    <Typography variant="h6" fontWeight={600}>
                                                        {investor.name}
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        {investor.type}
                                                    </Typography>
                                                </Box>
                                                <Typography variant="h5" fontWeight={700} color="#26a69a">
                                                    ₹{(investor.portfolioValue).toFixed(0)} Cr
                                                </Typography>
                                            </Box>
                                        </AccordionSummary>
                                        <AccordionDetails>
                                            <Box sx={{ mt: 2 }}>
                                                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                                                    Top Holdings
                                                </Typography>
                                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
                                                    {investor.topHoldings.map((holding: any) => (
                                                        <Box 
                                                            key={holding.symbol}
                                                            sx={{ 
                                                                display: 'flex', 
                                                                justifyContent: 'space-between', 
                                                                alignItems: 'center',
                                                                p: 2,
                                                                bgcolor: 'rgba(255,255,255,0.04)',
                                                                borderRadius: 1,
                                                            }}
                                                        >
                                                            <Box>
                                                                <Typography variant="body1" fontWeight={600}>
                                                                    {holding.symbol}
                                                                </Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    {holding.name}
                                                                </Typography>
                                                            </Box>
                                                            <Box sx={{ textAlign: 'right' }}>
                                                                <Typography variant="body1" fontWeight={600}>
                                                                    ₹{holding.value.toFixed(0)} Cr
                                                                </Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    {holding.weight.toFixed(1)}%
                                                                </Typography>
                                                            </Box>
                                                        </Box>
                                                    ))}
                                                </Box>
                                            </Box>
                                        </AccordionDetails>
                                    </Accordion>
                                ))}
                            </Box>
                        </TabPanel>

                        {/* Recent Buys Tab */}
                        <TabPanel value={tabValue} index={2}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 2 }}>
                                {mostBoughtStocks.map((stock: any) => (
                                    <Paper 
                                        key={stock.symbol}
                                        sx={{ 
                                            p: 3, 
                                            bgcolor: '#141414', 
                                            border: '1px solid rgba(255,255,255,0.08)',
                                            cursor: 'pointer',
                                            '&:hover': { border: '1px solid rgba(38,166,154,0.3)' },
                                        }}
                                        onClick={() => navigate(`/stock/${stock.symbol}`)}
                                    >
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                                            <Typography variant="h6" fontWeight={600}>
                                                {stock.symbol}
                                            </Typography>
                                            <Chip 
                                                label={`${stock.buyers} Buyers`}
                                                size="small"
                                                sx={{ bgcolor: 'rgba(38,166,154,0.15)', color: '#26a69a' }}
                                            />
                                        </Box>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                            {stock.name}
                                        </Typography>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Typography variant="body2" color="text.secondary">
                                                Total Qty:
                                            </Typography>
                                            <Typography variant="body1" fontWeight={600}>
                                                {stock.totalQuantity.toLocaleString()}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                                            <Typography variant="body2" color="text.secondary">
                                                Avg Buy Price:
                                            </Typography>
                                            <Typography variant="body1" fontWeight={600} color="#26a69a">
                                                ₹{stock.avgBuyPrice.toFixed(2)}
                                            </Typography>
                                        </Box>
                                    </Paper>
                                ))}
                            </Box>
                        </TabPanel>
                    </Box>

                    {/* Sidebar - Summary */}
                    <Box sx={{ width: { xs: '100%', lg: 380 }, flexShrink: 0 }}>
                        <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)', mb: 3 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                <TrendingUpIcon sx={{ color: '#26a69a' }} />
                                <Typography variant="h6" fontWeight={600}>
                                    Top 3 Sectors
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {moneyFlow.slice(0, 3).map((sector: any, index: number) => (
                                    <Box key={sector.sector}>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                            <Typography variant="body2" fontWeight={600}>
                                                #{index + 1} {sector.sector}
                                            </Typography>
                                            <Typography 
                                                variant="body2" 
                                                color={sector.change >= 0 ? '#26a69a' : '#ef5350'}
                                                fontWeight={600}
                                            >
                                                {sector.change >= 0 ? '+' : ''}{sector.change.toFixed(1)}%
                                            </Typography>
                                        </Box>
                                        <Box sx={{ height: 4, bgcolor: 'rgba(255,255,255,0.1)', borderRadius: 2, overflow: 'hidden' }}>
                                            <Box 
                                                sx={{ 
                                                    height: '100%', 
                                                    bgcolor: sector.change >= 0 ? '#26a69a' : '#ef5350',
                                                    width: `${Math.abs(sector.change)}%`,
                                                }}
                                            />
                                        </Box>
                                    </Box>
                                ))}
                            </Box>
                        </Paper>

                        <Paper sx={{ p: 3, bgcolor: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                <PersonIcon sx={{ color: '#ff9800' }} />
                                <Typography variant="h6" fontWeight={600}>
                                    Most Active Investors
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {bigInvestors.slice(0, 3).map((investor: any, index: number) => (
                                    <Box 
                                        key={index}
                                        sx={{ 
                                            p: 2, 
                                            bgcolor: 'rgba(255,255,255,0.04)',
                                            borderRadius: 1,
                                        }}
                                    >
                                        <Typography variant="body1" fontWeight={600}>
                                            {investor.name}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {investor.type}
                                        </Typography>
                                        <Typography variant="body2" color="#26a69a" sx={{ mt: 1 }}>
                                            ₹{investor.portfolioValue.toFixed(0)} Cr
                                        </Typography>
                                    </Box>
                                ))}
                            </Box>
                        </Paper>
                    </Box>
                </Box>
            </Box>
        </Box>
    );
};

export default BigMoneyPage;
