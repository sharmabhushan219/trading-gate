import { useQuery } from '@tanstack/react-query'
import BarChartIcon from '@mui/icons-material/BarChart'
import { useNavigate } from 'react-router-dom'
import { closeTrade, fetchGateStatus, fetchTrades, placeTrade, fetchExpiries } from '../../services/gateApi'
import type { GateResponse, RuleName } from '../../services/gateApi'
import { useState, useEffect } from 'react'
import {
    Button, Dialog, DialogTitle, DialogContent, DialogActions, Switch,
    Accordion, AccordionSummary, AccordionDetails, FormGroup, FormControlLabel, Checkbox
} from '@mui/material'
import {
    Box, Container, Typography, Paper, Grid, Chip,
    CircularProgress, Alert, Divider, LinearProgress, Select, MenuItem, FormControl, InputLabel, TextField
} from '@mui/material'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import TrendingDownIcon from '@mui/icons-material/TrendingDown'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CancelIcon from '@mui/icons-material/Cancel'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import TradeMonitor from '../monitor/TradeMonitor'
import BookIcon from '@mui/icons-material/Book'
import SettingsIcon from '@mui/icons-material/Settings'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import PsychologyAltIcon from '@mui/icons-material/PsychologyAlt'
import BoltIcon from '@mui/icons-material/Bolt'
import LogoutIcon from '@mui/icons-material/Logout'
import ListIcon from '@mui/icons-material/List'
import AccountBalanceIcon from '@mui/icons-material/AccountBalance'
import { useAuth } from '../../auth/AuthProvider'
import OptionChain from '../Charts/OptionChain'
import { useLivePriceStream } from '../../hooks/useLivePriceStream'

// Gate color config
const gateConfig = {
    LOCKED: {
        color: '#ef5350',
        bg: 'rgba(239,83,80,0.08)',
        border: 'rgba(239,83,80,0.3)',
        label: '🔴 LOCKED',
        message: 'Conditions not met — do not trade',
    },
    READY: {
        color: '#ff9800',
        bg: 'rgba(255,152,0,0.08)',
        border: 'rgba(255,152,0,0.3)',
        label: '🟡 READY',
        message: 'Setup forming — get ready',
    },
    OPEN: {
        color: '#26a69a',
        bg: 'rgba(38,166,154,0.08)',
        border: 'rgba(38,166,154,0.3)',
        label: '🟢 OPEN',
        message: 'All conditions met — trade window is open!',
    },
}

// Single rule row
const RuleRow = ({ label, result }: { label: string; result: { passed: boolean; message: string } }) => (
    <Box sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        py: 1.5,
        borderBottom: '1px solid rgba(255,255,255,0.06)',
    }}>
        {result.passed
            ? <CheckCircleIcon sx={{ color: '#26a69a', fontSize: 20 }} />
            : <CancelIcon sx={{ color: '#ef5350', fontSize: 20 }} />
        }
        <Box sx={{ flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 500, textTransform: 'uppercase' }}>
                {label}
            </Typography>
            <Typography variant="caption" color="text.secondary">
                {result.message}
            </Typography>
        </Box>
        <Chip
            label={result.passed ? 'PASS' : 'FAIL'}
            size="small"
            sx={{
                bgcolor: result.passed ? 'rgba(38,166,154,0.15)' : 'rgba(239,83,80,0.15)',
                color: result.passed ? '#26a69a' : '#ef5350',
                fontWeight: 700,
                fontSize: '0.65rem',
                border: `1px solid ${result.passed ? 'rgba(38,166,154,0.3)' : 'rgba(239,83,80,0.3)'}`,
            }}
        />
    </Box>
)

// Trade setup card
const TradeSetup = ({
    data,
    selectedOption,
    plannedEntry,
    orderMode,
}: {
    data: GateResponse
    selectedOption: {
        token: string
        symbol: string
        lotSize: number
        type: 'CE' | 'PE'
        strike: number
        expiry: string
    } | null
    plannedEntry: number
    orderMode: 'MARKET' | 'LIMIT'
}) => {
    if (data.status !== 'OPEN' || !data.entryPrice || !data.stopLoss || !data.target) return null
    const risk = Math.abs(plannedEntry - data.stopLoss)
    const reward = Math.abs(data.target - plannedEntry)

    return (
        <Paper sx={{
            p: 3,
            mt: 3,
            border: '1px solid rgba(38,166,154,0.3)',
            bgcolor: 'rgba(38,166,154,0.05)',
        }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2, color: '#26a69a' }}>
                💰 Trade Setup
            </Typography>
            {selectedOption && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Contract: <strong>{selectedOption.symbol}</strong> ({selectedOption.type}) | Mode: <strong>{orderMode}</strong>
                </Typography>
            )}
            <Grid container spacing={2}>
                {[
                    { label: 'Entry', value: `₹${plannedEntry.toFixed(2)}`, color: '#fff' },
                    { label: 'Stop Loss', value: `₹${data.stopLoss?.toFixed(2)}`, color: '#ef5350' },
                    { label: 'Target', value: `₹${data.target?.toFixed(2)}`, color: '#26a69a' },
                    { label: 'Risk:Reward', value: risk > 0 ? `1 : ${(reward / risk).toFixed(1)}` : 'N/A', color: '#ff9800' },
                ].map(item => (
                    <Grid size={{ xs: 6, sm: 3 }} key={item.label}>
                        <Box sx={{
                            p: 1.5,
                            borderRadius: 1,
                            bgcolor: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            textAlign: 'center',
                        }}>
                            <Typography variant="caption" color="text.secondary" display="block">
                                {item.label}
                            </Typography>
                            <Typography variant="body1" fontWeight={700} sx={{ color: item.color, mt: 0.5 }}>
                                {item.value}
                            </Typography>
                        </Box>
                    </Grid>
                ))}
            </Grid>
        </Paper>
    )
}

const PredictionPanel = ({ data }: { data: GateResponse }) => {
    const forecastDirection = data.prediction.bias
    const learning = data.prediction.learning

    return (
        <Paper sx={{ p: 3, mb: 3, border: '1px solid rgba(255,255,255,0.1)' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <PsychologyAltIcon sx={{ color: '#90caf9' }} />
                <Typography variant="subtitle1" fontWeight={600}>
                    Sharp Move Forecast
                </Typography>
            </Box>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {data.prediction.summary}
            </Typography>

            <Grid container spacing={2} sx={{ mb: 2.5 }}>
                <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.04)' }}>
                        <Typography variant="caption" color="text.secondary">Move Chance</Typography>
                        <Typography variant="h6" fontWeight={800} color="#ffd54f">
                            {Math.round(data.prediction.sharpMoveProbability)}%
                        </Typography>
                    </Box>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.04)' }}>
                        <Typography variant="caption" color="text.secondary">Direction Confidence</Typography>
                        <Typography variant="h6" fontWeight={800} color="#90caf9">
                            {Math.round(data.prediction.directionConfidence)}%
                        </Typography>
                    </Box>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.04)' }}>
                        <Typography variant="caption" color="text.secondary">Forecast Bias</Typography>
                        <Typography
                            variant="h6"
                            fontWeight={800}
                            color={
                                forecastDirection === 'LONG'
                                    ? '#26a69a'
                                    : forecastDirection === 'SHORT'
                                        ? '#ef5350'
                                        : 'text.primary'
                            }
                        >
                            {forecastDirection ?? 'MIXED'}
                        </Typography>
                    </Box>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.04)' }}>
                        <Typography variant="caption" color="text.secondary">Learning Mode</Typography>
                        <Typography variant="h6" fontWeight={800} color="#ce93d8">
                            {learning.status.replace('_', ' ')}
                        </Typography>
                    </Box>
                </Grid>
            </Grid>

            <Box sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.75 }}>
                    <Typography variant="caption" color="text.secondary">Sharp move likelihood</Typography>
                    <Typography variant="caption" color="text.secondary">
                        {Math.round(data.prediction.sharpMoveProbability)}%
                    </Typography>
                </Box>
                <LinearProgress
                    variant="determinate"
                    value={data.prediction.sharpMoveProbability}
                    sx={{
                        height: 8,
                        borderRadius: 999,
                        bgcolor: 'rgba(255,255,255,0.08)',
                        '& .MuiLinearProgress-bar': {
                            bgcolor: '#ffd54f',
                            borderRadius: 999,
                        },
                    }}
                />
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                <Chip
                    icon={<BoltIcon />}
                    label={`Readiness: ${data.prediction.readiness}`}
                    size="small"
                    sx={{ bgcolor: 'rgba(255,213,79,0.14)', color: '#ffd54f' }}
                />
                <Chip
                    label={`Samples: ${learning.sampleSize}`}
                    size="small"
                    sx={{ bgcolor: 'rgba(144,202,249,0.14)', color: '#90caf9' }}
                />
                <Chip
                    label={learning.winRate === null ? 'Win rate: n/a' : `Win rate: ${Math.round(learning.winRate * 100)}%`}
                    size="small"
                    sx={{ bgcolor: 'rgba(38,166,154,0.14)', color: '#26a69a' }}
                />
                <Chip
                    label={`Learning impact: ${learning.influencePercent >= 0 ? '+' : ''}${learning.influencePercent}%`}
                    size="small"
                    sx={{
                        bgcolor: learning.influencePercent >= 0 ? 'rgba(38,166,154,0.14)' : 'rgba(239,83,80,0.14)',
                        color: learning.influencePercent >= 0 ? '#26a69a' : '#ef5350',
                    }}
                />
            </Box>

            <Box>
                {data.prediction.reasons.map(reason => (
                    <Typography key={reason} variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                        • {reason}
                    </Typography>
                ))}
            </Box>
        </Paper>
    )
}

const TradingGate = () => {
    const [confirmOpen, setConfirmOpen] = useState(false)
    const [isPlacing, setIsPlacing] = useState(false)
    const [tradeResult, setTradeResult] = useState<any>(null)
    const [isPaper, setIsPaper] = useState(true) // default to paper trading!
    const [selectedRules, setSelectedRules] = useState<RuleName[]>(['trend', 'rsi', 'macd', 'resistance', 'breakout'])
    const [activeTrade, setActiveTrade] = useState<any>(null)
    const [isCheckingTrade, setIsCheckingTrade] = useState(true)
    const [selectedExpiry, setSelectedExpiry] = useState<string>('')
    const [selectedOption, setSelectedOption] = useState<{
        token: string
        symbol: string
        lotSize: number
        type: 'CE' | 'PE'
        strike: number
        expiry: string
    } | null>(null)
    const [orderMode, setOrderMode] = useState<'MARKET' | 'LIMIT'>('MARKET')
    const [limitPriceInput, setLimitPriceInput] = useState<string>('')
    const { livePrice } = useLivePriceStream(true)
    const navigate = useNavigate()
    const { logout, username } = useAuth()

    useEffect(() => {
        setSelectedOption(null)
    }, [selectedExpiry])

    const parsedLimitPrice = Number(limitPriceInput)
    const hasValidLimitPrice = Number.isFinite(parsedLimitPrice) && parsedLimitPrice > 0

    // Check for an open trade on mount
    useEffect(() => {
        const checkForOpenTrade = async () => {
            try {
                const trades = await fetchTrades()
                const openTrade = trades.find((t: any) => t.status === 'OPEN')
                setActiveTrade(openTrade || null)
            } catch (err) {
                console.error("Could not check for open trades", err)
            } finally {
                setIsCheckingTrade(false)
            }
        }
        checkForOpenTrade()
    }, [])

    const { data, isLoading, error, dataUpdatedAt } = useQuery({
        queryKey: ['gate', selectedRules],
        queryFn: () => fetchGateStatus(selectedRules),
        refetchInterval: 5000,
        refetchIntervalInBackground: true,
        staleTime: 0,
    })

    const { data: expiriesData } = useQuery({
        queryKey: ['expiries'],
        queryFn: fetchExpiries,
    })

    const toggleRule = (ruleId: RuleName) => {
        setSelectedRules(prev =>
            prev.includes(ruleId)
                ? prev.filter(id => id !== ruleId)
                : [...prev, ruleId]
        )
    }

    // Show a loader while checking for trades or fetching gate status
    if (isCheckingTrade || isLoading) return (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
            <Box sx={{ textAlign: 'center' }}>
                <CircularProgress sx={{ color: '#26a69a', mb: 2 }} />
                <Typography color="text.secondary">Analysing market conditions...</Typography>
            </Box>
        </Box>
    )

    if (error) return (
        <Container maxWidth="sm" sx={{ mt: 8 }}>
            <Alert severity="error">Failed to fetch gate status. Is the backend running?</Alert>
        </Container>
    )

    const handleExitTrade = async () => {
        if (!activeTrade) return
        try {
            await closeTrade(activeTrade.id)
            setActiveTrade(null) // Return to gate screen
        } catch (err) {
            console.error("Failed to close trade", err)
            // Optionally show an error to the user
        }
    }

    // Extract the header so it shows up in both the Gate and Trade Monitor views
    const renderHeader = () => (
        <Box sx={{ mb: 4, textAlign: 'center' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="caption" color="text.secondary">
                    Signed in as {username}
                </Typography>
                <Button
                    startIcon={<LogoutIcon />}
                    onClick={logout}
                    variant="text"
                    size="small"
                    color="inherit"
                >
                    Logout
                </Button>
            </Box>
            <Typography variant="h5" fontWeight={700} sx={{ letterSpacing: 2, color: 'text.secondary', mb: 0.5 }}>
                NIFTY 50
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mb: 2 }}>
                <Button
                    startIcon={<BarChartIcon />}
                    onClick={() => navigate('/chart')}
                    variant="outlined"
                    size="small"
                >
                    View Chart
                </Button>
                <Button
                    startIcon={<BookIcon />}
                    onClick={() => navigate('/journal')}
                    variant="outlined"
                    size="small"
                >
                    Journal
                </Button>
                <Button
                    startIcon={<ListIcon />}
                    onClick={() => navigate('/watchlist')}
                    variant="outlined"
                    size="small"
                >
                    Watchlist
                </Button>
                <Button
                    startIcon={<AccountBalanceIcon />}
                    onClick={() => navigate('/bigmoney')}
                    variant="outlined"
                    size="small"
                >
                    Big Money
                </Button>
            </Box>
            {!activeTrade && dataUpdatedAt && (
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
                    <AccessTimeIcon sx={{ fontSize: 12 }} />
                    Last updated: {new Date(dataUpdatedAt).toLocaleTimeString('en-IN')}
                </Typography>
            )}
        </Box>
    )

    if (!data) return null // Gate data is not available

    if (!data.rules) return (
        <Container maxWidth="sm" sx={{ mt: 8 }}>
            {renderHeader()}
            <Alert severity="warning">
                {data.message || 'Gate data is unavailable right now. Please try again shortly.'}
            </Alert>
        </Container>
    )

    const rules = data.rules
    const effectiveCurrentPrice = livePrice ?? data.currentPrice
    const plannedEntry = orderMode === 'LIMIT' && hasValidLimitPrice
        ? parsedLimitPrice
        : (selectedOption?.strike ?? data.entryPrice ?? 0)
    const selectedDirection = selectedOption?.type === 'CE' ? 'LONG' : selectedOption?.type === 'PE' ? 'SHORT' : data.direction
    const filteredRulesEntries = (Object.entries(rules) as Array<[RuleName, NonNullable<GateResponse['rules']>[RuleName]]>)
        .filter(([key]) => selectedRules.includes(key));
    const rulesPassedCount = filteredRulesEntries.filter(([, r]) => r.passed).length
    const totalRules = filteredRulesEntries.length

    const config = gateConfig[data.status]

    const handleTrade = async () => {
        if (!selectedOption) {
            setTradeResult({
                success: false,
                message: 'Please select a CE/PE contract from the option chain before placing the order.'
            })
            return
        }
        if (orderMode === 'LIMIT' && !hasValidLimitPrice) {
            setTradeResult({
                success: false,
                message: 'Please enter a valid limit price above 0.'
            })
            return
        }
        setIsPlacing(true)
        try {
            const result = await placeTrade({
                direction: selectedDirection!,
                currentPrice: selectedOption?.strike ?? effectiveCurrentPrice ?? data.entryPrice!,
                stopLoss: data.stopLoss!,
                target: data.target!,
                isPaper,
                selectedRules,
                expiry: selectedExpiry || undefined,
                selectedOption: selectedOption ?? undefined,
                orderMode,
                limitPrice: orderMode === 'LIMIT' ? parsedLimitPrice : undefined,
            })
            setTradeResult(result)
            if (result.success && result.trade) {
                setActiveTrade(result.trade)
            }
        } catch (err) {
            console.error('Trade failed:', err)
            setTradeResult({ success: false, message: `Connection failed. Check backend console.` })
        } finally {
            setIsPlacing(false)
            setConfirmOpen(false)
        }
    }

    return (
        <Box sx={{
            minHeight: '100vh',
            bgcolor: '#0a0a0a',
            py: 4,
        }}>
            <Container maxWidth="sm">

                {renderHeader()}

                {/* Setup Configuration */}
                <Accordion sx={{ mb: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', backgroundImage: 'none' }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <SettingsIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
                            <Typography variant="subtitle2" fontWeight={600} color="text.secondary">
                                SETUP CONFIGURATION
                            </Typography>
                        </Box>
                    </AccordionSummary>
                    <AccordionDetails>
                        <FormGroup row>
                            <FormControlLabel
                                control={<Checkbox size="small" checked={selectedRules.includes('trend')} onChange={() => toggleRule('trend')} />}
                                label={<Typography variant="caption">Moving Average (Trend)</Typography>}
                            />
                            <FormControlLabel
                                control={<Checkbox size="small" checked={selectedRules.includes('rsi')} onChange={() => toggleRule('rsi')} />}
                                label={<Typography variant="caption">RSI</Typography>}
                            />
                            <FormControlLabel
                                control={<Checkbox size="small" checked={selectedRules.includes('macd')} onChange={() => toggleRule('macd')} />}
                                label={<Typography variant="caption">MACD</Typography>}
                            />
                            <FormControlLabel
                                control={<Checkbox size="small" checked={selectedRules.includes('resistance')} onChange={() => toggleRule('resistance')} />}
                                label={<Typography variant="caption">Levels (Price Action)</Typography>}
                            />
                            <FormControlLabel
                                control={<Checkbox size="small" checked={selectedRules.includes('breakout')} onChange={() => toggleRule('breakout')} />}
                                label={<Typography variant="caption">Breakout (Price Action)</Typography>}
                            />
                        </FormGroup>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontStyle: 'italic' }}>
                            * Uncheck a rule to exclude it from the Gate logic.
                        </Typography>
                    </AccordionDetails>
                </Accordion>

                {/* Active Trade Monitor */}
                {activeTrade && (
                    <Box sx={{ mb: 4 }}>
                        <TradeMonitor
                            tradeId={activeTrade.id}
                            direction={activeTrade.direction}
                            slLevel={activeTrade.stopLoss}
                            entryPrice={activeTrade.niftyEntryPrice!} // NIFTY entry price
                            target={activeTrade.target}
                            onExit={handleExitTrade}
                        />
                    </Box>
                )}

                {/* Mode Toggle */}
                <Box sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    mb: 2,
                    p: 1,
                    borderRadius: 2,
                    bgcolor: isPaper ? 'rgba(255,152,0,0.1)' : 'rgba(239,83,80,0.1)',
                    border: `1px solid ${isPaper ? 'rgba(255,152,0,0.3)' : 'rgba(239,83,80,0.3)'}`,
                }}>
                    <Typography variant="body2" color={isPaper ? '#ff9800' : 'text.secondary'}>
                        📝 Paper
                    </Typography>
                    <Switch
                        checked={!isPaper}
                        onChange={() => setIsPaper(!isPaper)}
                        sx={{
                            '& .MuiSwitch-thumb': {
                                bgcolor: isPaper ? '#ff9800' : '#ef5350'
                            },
                            '& .MuiSwitch-track': {
                                bgcolor: isPaper ? 'rgba(255,152,0,0.5)' : 'rgba(239,83,80,0.5)'
                            }
                        }}
                    />
                    <Typography variant="body2" color={!isPaper ? '#ef5350' : 'text.secondary'}>
                        💰 Real Money
                    </Typography>
                </Box>

                {/* Warning when switching to real money */}
                {!isPaper && (
                    <Alert severity="warning" sx={{ mb: 2 }}>
                        ⚠️ Real money mode — orders will be placed on AngelOne!
                    </Alert>
                )}

                {/* Expiry Selection */}
                <Paper sx={{ p: 3, mb: 3, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                        📅 Option Expiry
                    </Typography>
                    <FormControl fullWidth>
                        <InputLabel>Choose Expiry Date</InputLabel>
                        <Select
                            value={selectedExpiry}
                            onChange={(e) => setSelectedExpiry(e.target.value)}
                            label="Choose Expiry Date"
                        >
                            {expiriesData?.success && expiriesData.expiries?.map((expiry: any) => (
                                <MenuItem key={expiry.raw} value={expiry.raw}>
                                    {expiry.formatted}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                        * Leave empty to use nearest expiry automatically
                    </Typography>
                </Paper>

                {/* Option Chain */}
                <OptionChain
                    currentPrice={effectiveCurrentPrice}
                    selectedExpiry={selectedExpiry}
                    onExpiryChange={setSelectedExpiry}
                    selectedOptionToken={selectedOption?.token ?? null}
                    onSelectOption={setSelectedOption}
                />
                {selectedOption && (
                    <Alert severity="info" sx={{ mb: 3 }}>
                        Selected contract: <strong>{selectedOption.symbol}</strong> ({selectedOption.type}, Strike ₹{selectedOption.strike.toFixed(2)})
                    </Alert>
                )}

                {/* Order Type */}
                <Paper sx={{ p: 3, mb: 3, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                        🎛️ Order Type
                    </Typography>
                    <FormControl fullWidth sx={{ mb: orderMode === 'LIMIT' ? 2 : 0 }}>
                        <InputLabel>Order Mode</InputLabel>
                        <Select
                            value={orderMode}
                            label="Order Mode"
                            onChange={(e) => setOrderMode(e.target.value as 'MARKET' | 'LIMIT')}
                        >
                            <MenuItem value="MARKET">MARKET</MenuItem>
                            <MenuItem value="LIMIT">LIMIT</MenuItem>
                        </Select>
                    </FormControl>
                    {orderMode === 'LIMIT' && (
                        <TextField
                            fullWidth
                            type="number"
                            label="Limit Price"
                            value={limitPriceInput}
                            onChange={(e) => setLimitPriceInput(e.target.value)}
                            inputProps={{ min: 0, step: '0.05' }}
                            helperText="Enter the exact option premium limit price."
                        />
                    )}
                </Paper>

                {/* Main Gate Status Card */}
                <Paper sx={{
                    p: 4,
                    textAlign: 'center',
                    border: `1px solid ${config.border}`,
                    bgcolor: config.bg,
                    mb: 3,
                }}>
                    <Typography variant="h3" fontWeight={800} sx={{ color: config.color, mb: 1, letterSpacing: 1 }}>
                        {config.label}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        {config.message}
                    </Typography>

                    {/* Direction badge */}
                    {data.direction && (
                        <Chip
                            icon={data.direction === 'LONG' ? <TrendingUpIcon /> : <TrendingDownIcon />}
                            label={data.direction}
                            sx={{
                                bgcolor: data.direction === 'LONG' ? 'rgba(38,166,154,0.2)' : 'rgba(239,83,80,0.2)',
                                color: data.direction === 'LONG' ? '#26a69a' : '#ef5350',
                                fontWeight: 700,
                                border: `1px solid ${data.direction === 'LONG' ? 'rgba(38,166,154,0.4)' : 'rgba(239,83,80,0.4)'}`,
                                mt: 1,
                            }}
                        />
                    )}
                    {!data.direction && data.prediction.bias && (
                        <Chip
                            icon={data.prediction.bias === 'LONG' ? <TrendingUpIcon /> : <TrendingDownIcon />}
                            label={`Forecast ${data.prediction.bias}`}
                            sx={{
                                bgcolor: data.prediction.bias === 'LONG' ? 'rgba(38,166,154,0.12)' : 'rgba(239,83,80,0.12)',
                                color: data.prediction.bias === 'LONG' ? '#26a69a' : '#ef5350',
                                fontWeight: 700,
                                border: `1px solid ${data.prediction.bias === 'LONG' ? 'rgba(38,166,154,0.35)' : 'rgba(239,83,80,0.35)'}`,
                                mt: 1,
                            }}
                        />
                    )}

                    {/* Progress bar */}
                    <Box sx={{ mt: 3 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography variant="caption" color="text.secondary">Conditions met</Typography>
                            <Typography variant="caption" color="text.secondary">{rulesPassedCount}/{totalRules}</Typography>
                        </Box>
                        <LinearProgress
                            variant="determinate"
                            value={(rulesPassedCount / totalRules) * 100}
                            sx={{
                                height: 6,
                                borderRadius: 3,
                                bgcolor: 'rgba(255,255,255,0.08)',
                                '& .MuiLinearProgress-bar': {
                                    bgcolor: config.color,
                                    borderRadius: 3,
                                }
                            }}
                        />
                    </Box>
                </Paper>

                <PredictionPanel data={data} />

                {/* Rules Checklist */}
                <Paper sx={{ p: 3, mb: 3 }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                        📋 Rules Checklist
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    {filteredRulesEntries.map(([key, rule], idx) => {
                        // ✅ Split resistance into two rows when LOCKED
                        if (key === 'resistance' && !data.direction) {
                            return (
                                <Box key={`resistance-group-${idx}`}>
                                    <RuleRow
                                        label="Resistance"
                                        result={{ passed: rule.passed, message: `₹${data.resistance?.toFixed(2)}` }}
                                    />
                                    <RuleRow
                                        label="Support"
                                        result={{ passed: rule.passed, message: `₹${data.support?.toFixed(2)}` }}
                                    />
                                </Box>
                            )
                        }

                        const labelMap: Record<string, string> = {
                            trend: 'Trend',
                            rsi: 'RSI',
                            macd: 'MACD',
                            resistance: data.direction === 'SHORT' ? 'Support' : 'Resistance',
                            breakout: data.direction === 'SHORT' ? 'Breakdown' : 'Breakout',
                        }

                        return (
                            <RuleRow
                                key={key}
                                label={labelMap[key] ?? key}
                                result={rule}
                            />
                        )
                    })}
                </Paper>

                {/* Levels */}
                <Paper sx={{ p: 3 }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                        📊 Key Levels
                    </Typography>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Box sx={{ textAlign: 'center' }}>
                            <Typography variant="caption" color="text.secondary" display="block">Resistance</Typography>
                            <Typography variant="body1" fontWeight={700} sx={{ color: '#ef5350' }}>
                                ₹{data.resistance?.toFixed(2) ?? 'N/A'}
                            </Typography>
                        </Box>
                        <Box sx={{ textAlign: 'center' }}>
                            <Typography variant="caption" color="text.secondary" display="block">Support</Typography>
                            <Typography variant="body1" fontWeight={700} sx={{ color: '#26a69a' }}>
                                ₹{data.support?.toFixed(2) ?? 'N/A'}
                            </Typography>
                        </Box>
                    </Box>
                </Paper>

                {/* Trade Setup (only shows when OPEN) */}
                <TradeSetup
                    data={data}
                    selectedOption={selectedOption}
                    plannedEntry={plannedEntry}
                    orderMode={orderMode}
                />
                {data.status === 'OPEN' && !activeTrade && (
                    <>
                        <Button
                            fullWidth
                            variant="contained"
                            size="large"
                            sx={{
                                mt: 3,
                                py: 2,
                                bgcolor: selectedOption?.type === 'CE'
                                    ? '#26a69a'
                                    : selectedOption?.type === 'PE'
                                        ? '#ef5350'
                                        : data.direction === 'LONG'
                                            ? '#26a69a'
                                            : '#ef5350',
                                fontSize: '1.1rem',
                                fontWeight: 700,
                            }}
                            onClick={() => setConfirmOpen(true)}
                        >
                            {selectedOption?.type === 'CE'
                                ? '📈 BUY CE'
                                : selectedOption?.type === 'PE'
                                    ? '📉 BUY PE'
                                    : data.direction === 'LONG'
                                        ? '📈 BUY CE'
                                        : '📉 BUY PE'}
                        </Button>

                        {/* Confirm Dialog */}
                        <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
                            <DialogTitle>
                                {isPaper ? '📝 Confirm Paper Trade' : '💰 Confirm Real Trade'}
                            </DialogTitle>
                            <DialogContent>
                                <Typography>Direction: <strong>{selectedDirection}</strong></Typography>
                                <Typography>
                                    Entry: <strong>₹{plannedEntry.toFixed(2)}</strong>
                                </Typography>
                                <Typography>
                                    Spot: <strong>₹{(effectiveCurrentPrice ?? data.currentPrice ?? 0).toFixed(2)}</strong>
                                </Typography>
                                <Typography>Order Mode: <strong>{orderMode}</strong></Typography>
                                {orderMode === 'LIMIT' && (
                                    <Typography>Limit Price: <strong>₹{parsedLimitPrice.toFixed(2)}</strong></Typography>
                                )}
                                <Typography>Stop Loss: <strong>₹{data.stopLoss?.toFixed(2)}</strong></Typography>
                                <Typography>Target: <strong>₹{data.target?.toFixed(2)}</strong></Typography>
                                {selectedOption && (
                                    <Typography>Contract: <strong>{selectedOption.symbol}</strong></Typography>
                                )}
                                {selectedExpiry && (
                                    <Typography>Expiry: <strong>{expiriesData?.expiries?.find((e: any) => e.raw === selectedExpiry)?.formatted}</strong></Typography>
                                )}
                                {isPaper ? (
                                    <Alert severity="info" sx={{ mt: 2 }}>
                                        📝 This is a paper trade — no real money involved!
                                    </Alert>
                                ) : (
                                    <Alert severity="error" sx={{ mt: 2 }}>
                                        ⚠️ This will place a REAL order with REAL money!
                                    </Alert>
                                )}
                            </DialogContent>
                            <DialogActions>
                                <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
                                <Button
                                    variant="contained"
                                    color={selectedOption?.type === 'CE' ? 'success' : 'error'}
                                    onClick={handleTrade}
                                    disabled={isPlacing}
                                >
                                    {isPlacing ? 'Placing...' : 'Confirm Trade'}
                                </Button>
                            </DialogActions>
                        </Dialog>

                        {/* Result */}
                        {tradeResult && (
                            <Alert severity={tradeResult.success ? 'success' : 'error'} sx={{ mt: 2 }}>
                                {tradeResult.success && tradeResult.order?.orderId
                                    ? `✅ Order placed! ID: ${tradeResult.order.orderId}`
                                    : tradeResult.message || (tradeResult.success ? 'Trade executed successfully' : 'Trade failed')}
                            </Alert>
                        )}
                    </>
                )}

            </Container>
        </Box>
    )
}

export default TradingGate
