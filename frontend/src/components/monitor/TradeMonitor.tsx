import { useEffect, useState, useRef } from 'react'
import axios from 'axios'
import { Box, Paper, Typography, Button, Alert } from '@mui/material'

interface TradeMonitorProps {
  direction: 'LONG' | 'SHORT'
  slLevel: number        // NIFTY SL price
  entryPrice: number     // NIFTY entry price
  target: number         // NIFTY target price
  optionSymbol: string   // e.g. NIFTY24MAR2623150CE
  optionToken: string    // for placing exit order
  onExit: () => void     // called after exit
}

const TradeMonitor: React.FC<TradeMonitorProps> = ({
  direction,
  slLevel,
  entryPrice,
  target,
  optionSymbol,
  onExit
}) => {
  const [currentPrice, setCurrentPrice] = useState<number | null>(null)
  const [slBreached, setSlBreached] = useState(false)
  const [targetHit, setTargetHit] = useState(false)

  // TODO 1: fetch live price every 15 seconds using useEffect + setInterval
  // hint: axios.get('http://localhost:3001/api/price')

  // TODO 2: check if SL breached
  // LONG  → SL breached if currentPrice < slLevel
  // SHORT → SL breached if currentPrice > slLevel

  // TODO 3: check if target hit
  // LONG  → target hit if currentPrice > target
  // SHORT → target hit if currentPrice < target

  // TODO 4: play alarm if SL breached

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

      {/* Current Price */}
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
          <Typography fontWeight={700}>₹{entryPrice.toFixed(2)}</Typography>
        </Box>
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="caption" color="#ef5350">Stop Loss</Typography>
          <Typography fontWeight={700} color="#ef5350">₹{slLevel.toFixed(2)}</Typography>
        </Box>
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="caption" color="#26a69a">Target</Typography>
          <Typography fontWeight={700} color="#26a69a">₹{target.toFixed(2)}</Typography>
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