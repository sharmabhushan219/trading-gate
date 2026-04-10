import { useEffect, useState } from 'react'
import axios from 'axios'
import { Box, Paper, Typography, Button, Alert } from '@mui/material'
import { useAlertSound } from '../../hooks/useAlertSound'
import { apiBaseUrl } from '../../services/gateApi'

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
  const [pnl, setPnl] = useState<number>(0) // Add state variable for PnL
  const { playAlert } = useAlertSound()
  const apiUrl = apiBaseUrl

  // 1. Fetch live price every 15 seconds
  useEffect(() => {
    const fetchData = async () => {
      try {
         const priceRes = await axios.get(`${apiUrl}/api/price`);
        setCurrentPrice(priceRes.data.price);

        // Fetch trades for actual option live PnL
        const tradesRes = await axios.get(`${apiUrl}/api/trades`);
        const openTrade = tradesRes.data.find((t: any) => tradeId ? t.id === tradeId : t.status === 'OPEN');
         if (openTrade && openTrade.livePnl !== undefined) {
          setPnl(openTrade.livePnl);
        } else {
          // Fallback to index point difference if no livePnl provided
          const baseEntry = entryPrice ?? priceRes.data.price;
          setPnl(direction === 'LONG' 
            ? priceRes.data.price - baseEntry 
            : baseEntry - priceRes.data.price);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };

    fetchData(); // Fetch immediately on mount
    const intervalId = setInterval(fetchData, 15000); // Fetch every 15 seconds

    return () => clearInterval(intervalId); // Cleanup on unmount
  }, [direction, entryPrice, tradeId, apiUrl]);

  // 2. Check if SL or Target is hit and play sound + auto exit
  useEffect(() => {
    if (currentPrice === null) return;

    // Check for Stop Loss only if not already breached
    if (!slBreached && slLevel !== undefined) {
      if (
        (direction === 'LONG' && currentPrice < slLevel) ||
        (direction === 'SHORT' && currentPrice > slLevel)
      ) {
        setSlBreached(true);
        playAlert(); // Play sound only when SL is first breached
        onExit();    // Automatically close the trade
      }
    }

    // Check for Target only if not already hit
    if (!targetHit && target !== undefined) {
      if (
        (direction === 'LONG' && currentPrice > target) ||
        (direction === 'SHORT' && currentPrice < target)
      ) {
        setTargetHit(true);
        playAlert(); // Play sound only when target is first hit
        // onExit(); // Uncomment to also auto-exit when target is hit
      }
    }
  }, [currentPrice, slBreached, targetHit, direction, slLevel, target, onExit])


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
          <Typography fontWeight={700} color="#ef5350">₹{slLevel?.toFixed(2) ?? 'N/A'}</Typography>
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
