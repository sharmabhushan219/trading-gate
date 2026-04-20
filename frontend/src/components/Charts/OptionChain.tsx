import {
    Box, Paper, Typography, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, Chip, Button, CircularProgress, Alert
} from '@mui/material'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchExpiries, fetchOptionChain } from '../../services/gateApi'

interface OptionChainProps {
    currentPrice?: number | null
    selectedExpiry: string
    onExpiryChange: (expiry: string) => void
    selectedOptionToken?: string | null
    onSelectOption?: (option: {
        token: string
        symbol: string
        lotSize: number
        type: 'CE' | 'PE'
        strike: number
        expiry: string
    }) => void
}

const OptionChain: React.FC<OptionChainProps> = ({
    currentPrice,
    selectedExpiry,
    onExpiryChange,
    selectedOptionToken,
    onSelectOption
}) => {
    const { data: expiriesData, isLoading: expiriesLoading } = useQuery({
        queryKey: ['expiries'],
        queryFn: fetchExpiries,
    })

    const { data: chainData, isLoading: chainLoading, error: chainError } = useQuery({
        queryKey: ['option-chain', selectedExpiry],
        queryFn: () => fetchOptionChain(selectedExpiry),
        enabled: !!selectedExpiry,
    })

    if (expiriesLoading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                <CircularProgress />
            </Box>
        )
    }

    const nearestRows = useMemo(() => {
        if (!chainData?.success || !Array.isArray(chainData.optionChain) || chainData.optionChain.length === 0) {
            return []
        }

        const sortedRows = [...chainData.optionChain].sort((a: any, b: any) => a.strike - b.strike)
        const anchorPrice = currentPrice ?? sortedRows[Math.floor(sortedRows.length / 2)]?.strike ?? 0
        const nearestCalls = sortedRows
            .filter((row: any) => row.call && row.strike >= anchorPrice)
            .slice(0, 5)
        const nearestPuts = sortedRows
            .filter((row: any) => row.put && row.strike <= anchorPrice)
            .slice(-5)
            .reverse()

        const maxRows = Math.max(nearestCalls.length, nearestPuts.length)
        return Array.from({ length: maxRows }).map((_, index) => ({
            call: nearestCalls[index] ?? null,
            put: nearestPuts[index] ?? null,
        }))
    }, [chainData, currentPrice])

    return (
        <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                📊 NIFTY Option Chain
            </Typography>

            {/* Expiry Selection */}
            <Box sx={{ mb: 3, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {expiriesData?.success && expiriesData.expiries?.map((expiry: any) => (
                    <Button
                        key={expiry.raw}
                        variant={selectedExpiry === expiry.raw ? 'contained' : 'outlined'}
                        size="small"
                        onClick={() => onExpiryChange(expiry.raw)}
                        sx={{ minWidth: 'auto' }}
                    >
                        {expiry.formatted}
                    </Button>
                ))}
            </Box>

            {/* Current Price Indicator */}
            {currentPrice && (
                <Box sx={{ mb: 2, p: 1, bgcolor: 'rgba(38,166,154,0.1)', borderRadius: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        Current NIFTY: <strong>₹{currentPrice.toFixed(2)}</strong>
                    </Typography>
                </Box>
            )}

            {/* Option Chain Table */}
            {chainLoading && (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                    <CircularProgress size={24} />
                </Box>
            )}

            {chainError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    Failed to load option chain
                </Alert>
            )}

            {chainData?.success && chainData.optionChain && (
                <>
                    <Typography variant="subtitle1" sx={{ mb: 2 }}>
                        📅 {chainData.expiryFormatted} Expiry
                    </Typography>

                    <TableContainer component={Paper} variant="outlined">
                        <Table size="small">
                            <TableHead>
                                <TableRow sx={{ bgcolor: 'rgba(0,0,0,0.04)' }}>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: '#26a69a' }}>CALL</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600 }}>Strike</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: '#ef5350' }}>PUT</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {nearestRows.map((row: any, idx: number) => {
                                    const strike = row.call?.strike ?? row.put?.strike ?? 0
                                    const isAtTheMoney = currentPrice && Math.abs(strike - currentPrice) < 10

                                    return (
                                        <TableRow
                                            key={`${row.call?.call?.token ?? 'na'}-${row.put?.put?.token ?? 'na'}-${idx}`}
                                            sx={{
                                                bgcolor: isAtTheMoney ? 'rgba(255,152,0,0.08)' : 'inherit',
                                                '&:hover': { bgcolor: 'rgba(0,0,0,0.04)' },
                                            }}
                                        >
                                            {/* CALL Option */}
                                            <TableCell align="center" sx={{
                                                bgcolor: row.call && selectedOptionToken === row.call.call.token ? 'rgba(38,166,154,0.15)' : 'inherit',
                                            }}>
                                                {row.call?.call ? (
                                                    <Box>
                                                        <Typography variant="body2" sx={{ color: '#26a69a', fontWeight: 500 }}>
                                                            {row.call.call.symbol}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Lot: {row.call.call.lotSize}
                                                        </Typography>
                                                        <Box sx={{ mt: 0.5 }}>
                                                            <Button
                                                                size="small"
                                                                variant={selectedOptionToken === row.call.call.token ? 'contained' : 'outlined'}
                                                                color="success"
                                                                onClick={() => {
                                                                    onSelectOption?.({
                                                                        token: row.call.call.token,
                                                                        symbol: row.call.call.symbol,
                                                                        lotSize: row.call.call.lotSize,
                                                                        type: 'CE',
                                                                        strike: row.call.strike,
                                                                        expiry: selectedExpiry,
                                                                    })
                                                                }}
                                                            >
                                                                {selectedOptionToken === row.call.call.token ? 'Selected' : 'Select CE'}
                                                            </Button>
                                                        </Box>
                                                    </Box>
                                                ) : (
                                                    <Typography variant="caption" color="text.secondary">-</Typography>
                                                )}
                                            </TableCell>

                                            <TableCell align="center" sx={{ fontWeight: 600 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                                                    ₹{strike.toFixed(2)}
                                                    {isAtTheMoney && (
                                                        <Chip
                                                            label="ATM"
                                                            size="small"
                                                            sx={{
                                                                bgcolor: 'rgba(255,152,0,0.2)',
                                                                color: '#ff9800',
                                                                fontSize: '0.7rem',
                                                                height: '18px'
                                                            }}
                                                        />
                                                    )}
                                                </Box>
                                            </TableCell>

                                            {/* PUT Option */}
                                            <TableCell align="center" sx={{
                                                bgcolor: row.put && selectedOptionToken === row.put.put.token ? 'rgba(239,83,80,0.15)' : 'inherit',
                                            }}>
                                                {row.put?.put ? (
                                                    <Box>
                                                        <Typography variant="body2" sx={{ color: '#ef5350', fontWeight: 500 }}>
                                                            {row.put.put.symbol}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Lot: {row.put.put.lotSize}
                                                        </Typography>
                                                        <Box sx={{ mt: 0.5 }}>
                                                            <Button
                                                                size="small"
                                                                variant={selectedOptionToken === row.put.put.token ? 'contained' : 'outlined'}
                                                                color="error"
                                                                onClick={() => {
                                                                    onSelectOption?.({
                                                                        token: row.put.put.token,
                                                                        symbol: row.put.put.symbol,
                                                                        lotSize: row.put.put.lotSize,
                                                                        type: 'PE',
                                                                        strike: row.put.strike,
                                                                        expiry: selectedExpiry,
                                                                    })
                                                                }}
                                                            >
                                                                {selectedOptionToken === row.put.put.token ? 'Selected' : 'Select PE'}
                                                            </Button>
                                                        </Box>
                                                    </Box>
                                                ) : (
                                                    <Typography variant="caption" color="text.secondary">-</Typography>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                        * Showing nearest 5 CE (above) and 5 PE (below) strikes
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        * Use Select CE / Select PE button to choose the contract for order
                    </Typography>
                </>
            )}

            {!selectedExpiry && (
                <Alert severity="info">
                    Select an expiry date above to view the option chain
                </Alert>
            )}
        </Paper>
    )
}

export default OptionChain