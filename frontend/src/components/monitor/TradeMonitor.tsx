import { useEffect, useState } from 'react'
import { Box, Paper, Typography, Button, Alert } from '@mui/material'
import { useAlertSound } from '../../hooks/useAlertSound'
import { api } from '../../services/gateApi'
import { useLivePriceStream } from '../../hooks/useLivePriceStream'

interface TradeMonitorProps {
  direction: 'LONG' | 'SHORT'
  slLevel?: number       // NIFTY SL price
  entryPrice?: number    // NIFTY entry price
  target?: number        // NIFTY target price
  onExit: () => void     // called after exit
  tradeId?: string       // Unique ID of the trade to monitor
}

const TradeMonitor: React.FC<TradeMonitorProps> = ({
  direction,
  slLevel,
  entryPrice,
  target,
  onExit,
  tradeId
}) => {
  const [currentPrice, setCurrentPrice] = useState<number | null>(null)
  const [slBreached, setSlBreached] = useState(false)
  const [targetHit, setTargetHit] = useState(false)
  const [pnl, setPnl] = useState<number>(0)
  const [currentSL, setCurrentSL] = useState<number | undefined>(slLevel)
  const [candleLow, setCandleLow] = useState<number | null>(null)
  const [lastTrailedAt, setLastTrailedAt] = useState<string>('')
  const { playAlert } = useAlertSound()
  const { livePrice } = useLivePriceStream(true)

  useEffect(() => {
    if (livePrice !== null) {
      setCurrentPrice(livePrice)
    }
  }, [livePrice])

  // 1. Fetch live price and chart data every few seconds
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [tradesRes, chartRes] = await Promise.all([
          api.get('/api/trades'),
          api.get('/api/chart'),
        ])

        let latestPrice = livePrice
        if (livePrice === null) {
          const priceRes = await api.get('/api/price')
          latestPrice = priceRes.data.price
          setCurrentPrice(latestPrice)
        }

        // Fetch trades for actual option live PnL
        const openTrade = tradesRes.data.find((t: any) => tradeId ? t.id === tradeId : t.status === 'OPEN')
        if (openTrade && openTrade.livePnl !== undefined) {
          setPnl(openTrade.livePnl)
          setCurrentSL(openTrade.stopLoss)
        } else {
          // Fallback to index point difference if no livePnl provided
          const fallbackPrice = latestPrice ?? entryPrice ?? currentPrice ?? 0
          const baseEntry = entryPrice ?? fallbackPrice
          setPnl(direction === 'LONG' 
            ? fallbackPrice - baseEntry 
            : baseEntry - fallbackPrice)
        }

        // Fetch chart data to get previous candle low for trailing stop
        if (chartRes.data.candles && chartRes.data.candles.length >= 2) {
          const prevCandle = chartRes.data.candles[chartRes.data.candles.length - 2]
          setCandleLow(prevCandle.low)
        }
      } catch (error) {
        console.error("Error fetching data:", error)
      }
    }

    fetchData() // Fetch immediately on mount
    const intervalId = setInterval(fetchData, 5000) // Keep other data fresh while price streams

    return () => clearInterval(intervalId)
  }, [direction, entryPrice, tradeId, livePrice])

  // 2. Trail stop loss at previous candle low for LONG trades
  useEffect(() => {
    if (!candleLow || !tradeId || !currentPrice || direction !== 'LONG') return

    // Only trail if price is above entry and candle low is better than current SL
    if (currentPrice > (entryPrice ?? 0) && candleLow > (currentSL ?? 0)) {
      const updateSL = async () => {
        try {
          await api.put(`/api/trades/${tradeId}/stoploss`, {
            stopLoss: candleLow
          })
          setCurrentSL(candleLow)
          setLastTrailedAt(new Date().toLocaleTimeString('en-IN'))
        } catch (error) {
          console.error("Failed to update stop loss:", error)
        }
      }
      
      updateSL()
    }
  }, [candleLow, tradeId, currentPrice, entryPrice, currentSL, direction])

  // 2b. Trail stop loss at previous candle high for SHORT trades
  useEffect(() => {
    if (!candleLow || !tradeId || !currentPrice || direction !== 'SHORT') return

    // For SHORT trades, we need the candle high (which we'll approximate from candleLow context)
    // Since we only have candleLow, we should ideally fetch full candle data
    // For now, SHORT trailing is disabled until we have full candle data
  }, [candleLow, tradeId, currentPrice, entryPrice, currentSL, direction])

  // 3. Check if SL or Target is hit and play sound + auto exit
  useEffect(() => {
    if (currentPrice === null) return

    // Check for Stop Loss only if not already breached
    if (!slBreached && currentSL !== undefined) {
      if (
        (direction === 'LONG' && currentPrice < currentSL) ||
        (direction === 'SHORT' && currentPrice > currentSL)
      ) {
        setSlBreached(true)
        playAlert()
        onExit()
      }
    }

    // Check for Target only if not already hit
    if (!targetHit && target !== undefined) {
      if (
        (direction === 'LONG' && currentPrice > target) ||
        (direction === 'SHORT' && currentPrice < target)
      ) {
        setTargetHit(true)
        playAlert()
        // onExit(); // Uncomment to also auto-exit when target is hit
      }
    }
  }, [currentPrice, slBreached, targetHit, direction, currentSL, target, onExit])


  return (
    <Paper sx={{
      p: 3,
      mt: 2,
      border: slBreached
        ? '2px solid #ef5350'
        : targetHit
          ? '2px solid #26a69a'
          : '1px solid rgba(255,255,255,0.1)'
    }}>
      <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
        🎯 Trade Monitor
      </Typography>

      {/* Live Option PnL Highlight Card */}
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        mb: 3, 
        p: 2, 
        bgcolor: pnl >= 0 ? 'rgba(38,166,154,0.1)' : 'rgba(239,83,80,0.1)', 
        borderRadius: 2, 
        border: `1px solid ${pnl >= 0 ? 'rgba(38,166,154,0.3)' : 'rgba(239,83,80,0.3)'}` 
      }}>
        <Typography color="text.secondary" fontWeight={600}>Live PnL</Typography>
        <Typography variant="h5" fontWeight={800} color={pnl >= 0 ? '#26a69a' : '#ef5350'}>
          {pnl >= 0 ? '+' : '-'}₹{Math.abs(pnl).toFixed(2)}
        </Typography>
      </Box>

      {/* Live NIFTY Index Price */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography color="text.secondary">Live NIFTY</Typography>
        <Typography variant="h6" fontWeight={700}>
          ₹{currentPrice?.toFixed(2) ?? '...'}
        </Typography>
      </Box>

      {/* Levels */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">Entry</Typography>
          <Typography fontWeight={700}>₹{entryPrice?.toFixed(2) ?? 'N/A'}</Typography>
        </Box>
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="caption" color="#ef5350">Stop Loss</Typography>
          <Typography fontWeight={700} color="#ef5350">₹{currentSL?.toFixed(2) ?? 'N/A'}</Typography>
          {lastTrailedAt && (
            <Typography variant="caption" sx={{ display: 'block', color: '#ffd54f', fontSize: '0.7rem' }}>
              🔄 Trailed: {lastTrailedAt}
            </Typography>
          )}
        </Box>
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="caption" color="#26a69a">Target</Typography>
          <Typography fontWeight={700} color="#26a69a">₹{target?.toFixed(2) ?? 'N/A'}</Typography>
        </Box>
      </Box>

      {/* SL Alert */}
      {slBreached && (
        <Alert
          severity="error"
          sx={{ mb: 2, fontSize: '1.1rem', fontWeight: 700 }}
        >
          🚨 STOP LOSS HIT! EXIT IMMEDIATELY!
        </Alert>
      )}

      {/* Target Alert */}
      {targetHit && (
        <Alert
          severity="success"
          sx={{ mb: 2, fontSize: '1.1rem', fontWeight: 700 }}
        >
          🎯 TARGET HIT! Consider booking profits!
        </Alert>
      )}

      {/* Exit Button */}
      <Button
        fullWidth
        variant="contained"
        color="error"
        size="large"
        onClick={onExit}
        sx={{ fontWeight: 700 }}
      >
        🚪 EXIT TRADE
      </Button>
    </Paper>
  )
}

export default TradeMonitor
