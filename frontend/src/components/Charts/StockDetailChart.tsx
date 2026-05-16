import { useEffect, useRef } from 'react'
import { Box, Paper, Typography } from '@mui/material'
import { createChart, CandlestickSeries, LineSeries } from 'lightweight-charts'
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts'

interface CandlePoint {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

interface IndicatorPoint {
  timestamp: string
  value: number
}

interface MacdPoint extends IndicatorPoint {
  signal: number | null
}

interface ChartBundle {
  candles: CandlePoint[]
  indicators: {
    ema20: IndicatorPoint[]
    rsi: IndicatorPoint[]
    macd: MacdPoint[]
  }
  levels: {
    support: number
    resistance: number
  }
}

interface StockDetailChartProps {
  symbol: string
  timeframeLabel: string
  bundle: ChartBundle
}

const toUtcTimestamp = (timestamp: string) => (new Date(timestamp).getTime() / 1000) as UTCTimestamp

const StockDetailChart = ({ symbol, timeframeLabel, bundle }: StockDetailChartProps) => {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const emaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const priceLinesRef = useRef<any[]>([])

  useEffect(() => {
    if (!chartContainerRef.current) {
      return undefined
    }

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height: 460,
      layout: {
        background: { color: '#07131d' },
        textColor: '#cbd5e1',
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.12)' },
        horzLines: { color: 'rgba(148,163,184,0.12)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(148,163,184,0.16)',
      },
      timeScale: {
        borderColor: 'rgba(148,163,184,0.16)',
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: {
          color: 'rgba(125,211,252,0.28)',
        },
        horzLine: {
          color: 'rgba(125,211,252,0.28)',
        },
      },
    })

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderUpColor: '#22c55e',
      borderDownColor: '#ef4444',
      wickUpColor: '#86efac',
      wickDownColor: '#fca5a5',
    })

    const emaSeries = chart.addSeries(LineSeries, {
      color: '#fbbf24',
      lineWidth: 2,
      lastValueVisible: false,
      priceLineVisible: false,
    })

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth })
      }
    }

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    emaSeriesRef.current = emaSeries

    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
      chartRef.current = null
      candleSeriesRef.current = null
      emaSeriesRef.current = null
      priceLinesRef.current = []
    }
  }, [])

  useEffect(() => {
    if (!chartRef.current || !candleSeriesRef.current || !emaSeriesRef.current) {
      return
    }

    candleSeriesRef.current.setData(
      bundle.candles.map((candle) => ({
        time: toUtcTimestamp(candle.timestamp),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      }))
    )

    emaSeriesRef.current.setData(
      bundle.indicators.ema20.map((point) => ({
        time: toUtcTimestamp(point.timestamp),
        value: point.value,
      }))
    )

    priceLinesRef.current.forEach((line) => {
      try {
        candleSeriesRef.current?.removePriceLine(line)
      } catch {
        // Ignore stale price lines from previous renders.
      }
    })
    priceLinesRef.current = []

    const resistanceLine = candleSeriesRef.current.createPriceLine({
      price: bundle.levels.resistance,
      color: '#f87171',
      lineWidth: 1,
      lineStyle: 2,
      title: 'Resistance',
    })

    const supportLine = candleSeriesRef.current.createPriceLine({
      price: bundle.levels.support,
      color: '#34d399',
      lineWidth: 1,
      lineStyle: 2,
      title: 'Support',
    })

    priceLinesRef.current.push(resistanceLine, supportLine)
    chartRef.current.timeScale().fitContent()
  }, [bundle])

  const latest = bundle.candles[bundle.candles.length - 1]
  const range = latest ? latest.high - latest.low : 0

  return (
    <Paper
      sx={{
        p: { xs: 2, md: 2.5 },
        borderRadius: 4,
        border: '1px solid rgba(148,163,184,0.12)',
        background: 'linear-gradient(180deg, rgba(8,19,29,0.96), rgba(10,20,30,0.78))',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="overline" sx={{ color: '#7dd3fc', letterSpacing: '0.16em', fontWeight: 700 }}>
            {symbol} PRICE STRUCTURE
          </Typography>
          <Typography variant="h6" fontWeight={800}>
            {timeframeLabel} Candles with EMA20
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 2.5, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">
              Session range
            </Typography>
            <Typography variant="body1" fontWeight={700}>
              ₹{range.toFixed(2)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">
              Support
            </Typography>
            <Typography variant="body1" fontWeight={700}>
              ₹{bundle.levels.support.toFixed(2)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">
              Resistance
            </Typography>
            <Typography variant="body1" fontWeight={700}>
              ₹{bundle.levels.resistance.toFixed(2)}
            </Typography>
          </Box>
        </Box>
      </Box>

      <Box
        ref={chartContainerRef}
        sx={{
          height: 460,
          borderRadius: 3,
          overflow: 'hidden',
          border: '1px solid rgba(148,163,184,0.1)',
        }}
      />
    </Paper>
  )
}

export type { ChartBundle }
export default StockDetailChart
