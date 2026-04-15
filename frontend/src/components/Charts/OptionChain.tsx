import { useState } from 'react'
import {
    Box, Paper, Typography, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, Chip, Button, CircularProgress, Alert
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { fetchExpiries, fetchOptionChain } from '../../services/gateApi'

interface OptionChainProps {
    currentPrice?: number | null
}

const OptionChain: React.FC<OptionChainProps> = ({ currentPrice }) => {
    const [selectedExpiry, setSelectedExpiry] = useState<string>('')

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
                        onClick={() => setSelectedExpiry(expiry.raw)}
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
                                    <TableCell align="center" sx={{ fontWeight: 600 }}>Strike</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: '#26a69a' }}>CALL</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: '#ef5350' }}>PUT</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {chainData.optionChain.map((row: any) => {
                                    const isAtTheMoney = currentPrice && Math.abs(row.strike - currentPrice) < 10

                                    return (
                                        <TableRow
                                            key={row.strike}
                                            sx={{
                                                bgcolor: isAtTheMoney ? 'rgba(255,152,0,0.08)' : 'inherit',
                                                '&:hover': { bgcolor: 'rgba(0,0,0,0.04)' }
                                            }}
                                        >
                                            <TableCell align="center" sx={{ fontWeight: 600 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                                                    ₹{row.strike.toFixed(2)}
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

                                            {/* CALL Option */}
                                            <TableCell align="center">
                                                {row.call ? (
                                                    <Box>
                                                        <Typography variant="body2" sx={{ color: '#26a69a', fontWeight: 500 }}>
                                                            {row.call.symbol}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Lot: {row.call.lotSize}
                                                        </Typography>
                                                    </Box>
                                                ) : (
                                                    <Typography variant="caption" color="text.secondary">-</Typography>
                                                )}
                                            </TableCell>

                                            {/* PUT Option */}
                                            <TableCell align="center">
                                                {row.put ? (
                                                    <Box>
                                                        <Typography variant="body2" sx={{ color: '#ef5350', fontWeight: 500 }}>
                                                            {row.put.symbol}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Lot: {row.put.lotSize}
                                                        </Typography>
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
                        * ATM = At The Money (within ₹10 of current price)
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