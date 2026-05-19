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

const StockDetailChart = ({ symbol, timeframeLabel, bundle }: StockDetailChartProps) => {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const rsiContainerRef = useRef<HTMLDivElement>(null)
  const macdContainerRef = useRef<HTMLDivElement>(null)

  const chartRef = useRef<IChartApi | null>(null)
  const rsiChartRef = useRef<IChartApi | null>(null)
  const macdChartRef = useRef<IChartApi | null>(null)

  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const emaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const macdSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const macdSignalSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)

  const priceLinesRef = useRef<any[]>([])

  useEffect(() => {
    if (!chartContainerRef.current) return

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth })
      }
      if (rsiContainerRef.current && rsiChartRef.current) {
        rsiChartRef.current.applyOptions({ width: rsiContainerRef.current.clientWidth })
      }
      if (macdContainerRef.current && macdChartRef.current) {
        macdChartRef.current.applyOptions({ width: macdContainerRef.current.clientWidth })
      }
    }

    const commonChartOptions = {
      layout: {
        background: { color: 'transparent' },
        textColor: '#cbd5e1',
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.12)' },
        horzLines: { color: 'rgba(148,163,184,0.12)' },
      },
      timeScale: {
        borderColor: 'rgba(148,163,184,0.16)',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(148,163,184,0.16)',
      },
      crosshair: {
        vertLine: { color: 'rgba(125,211,252,0.28)' },
        horzLine: { color: 'rgba(125,211,252,0.28)' },
      },
    }

    // Main Chart
    const chart = createChart(chartContainerRef.current, {
      ...commonChartOptions,
      width: chartContainerRef.current.clientWidth,
      height: 460,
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

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    emaSeriesRef.current = emaSeries

    // RSI Chart
    if (rsiContainerRef.current) {
      const rsiChart = createChart(rsiContainerRef.current, {
        ...commonChartOptions,
        width: rsiContainerRef.current.clientWidth,
        height: 150,
      })

      const rsiSeries = rsiChart.addSeries(LineSeries, {
        color: '#c084fc',
        lineWidth: 2,
      })

      rsiSeries.createPriceLine({
        price: 50,
        color: 'rgba(148,163,184,0.4)',
        lineWidth: 1,
        lineStyle: 2,
        title: '50',
      })

      rsiChartRef.current = rsiChart
      rsiSeriesRef.current = rsiSeries
    }

    // MACD Chart
    if (macdContainerRef.current) {
      const macdChart = createChart(macdContainerRef.current, {
        ...commonChartOptions,
        width: macdContainerRef.current.clientWidth,
        height: 150,
      })

      const macdSeries = macdChart.addSeries(LineSeries, {
        color: '#38bdf8',
        lineWidth: 2,
      })

      const macdSignalSeries = macdChart.addSeries(LineSeries, {
        color: '#fbbf24',
        lineWidth: 1,
      })

      macdChartRef.current = macdChart
      macdSeriesRef.current = macdSeries
      macdSignalSeriesRef.current = macdSignalSeries
    }

    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
      rsiChartRef.current?.remove()
      macdChartRef.current?.remove()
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

    // Prepare timestamp conversion based on resolution
    const formatTime = (ts: string) => {
        const isDailyOrHigher = ts.length === 10; // yyyy-mm-dd
        return isDailyOrHigher ? ts : ((new Date(ts).getTime() / 1000) as UTCTimestamp);
    }

    const parseSortKey = (ts: string) => new Date(ts).getTime()

    // 1. Candles
    const uniqueCandles = new Map()
    bundle.candles.forEach((candle) => {
      const sortKey = parseSortKey(candle.timestamp)
      if (!uniqueCandles.has(sortKey)) {
        uniqueCandles.set(sortKey, {
          time: formatTime(candle.timestamp) as any,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          sortKey
        })
      }
    })
    const sortedCandles = Array.from(uniqueCandles.values())
        .sort((a, b) => a.sortKey - b.sortKey)
        .map(({ sortKey, ...rest }) => rest)

    candleSeriesRef.current.setData(sortedCandles)

    // 2. EMA
    const uniqueEma = new Map()
    bundle.indicators.ema20.forEach((point) => {
      const sortKey = parseSortKey(point.timestamp)
      if (!uniqueEma.has(sortKey)) {
        uniqueEma.set(sortKey, {
          time: formatTime(point.timestamp) as any,
          value: point.value,
          sortKey
        })
      }
    })
    const sortedEma = Array.from(uniqueEma.values())
        .sort((a, b) => a.sortKey - b.sortKey)
        .map(({ sortKey, ...rest }) => rest)

    emaSeriesRef.current.setData(sortedEma)

    // 3. RSI
    if (rsiSeriesRef.current) {
        const uniqueRsi = new Map()
        bundle.indicators.rsi.forEach((point) => {
          const sortKey = parseSortKey(point.timestamp)
          if (!uniqueRsi.has(sortKey)) {
            uniqueRsi.set(sortKey, {
              time: formatTime(point.timestamp) as any,
              value: point.value,
              sortKey
            })
          }
        })
        const sortedRsi = Array.from(uniqueRsi.values())
            .sort((a, b) => a.sortKey - b.sortKey)
            .map(({ sortKey, ...rest }) => rest)
    
        rsiSeriesRef.current.setData(sortedRsi)
    }

    // 4. MACD
    if (macdSeriesRef.current && macdSignalSeriesRef.current) {
        const uniqueMacd = new Map()
        const uniqueSignal = new Map()

        bundle.indicators.macd.forEach((point) => {
          const sortKey = parseSortKey(point.timestamp)
          if (!uniqueMacd.has(sortKey)) {
            uniqueMacd.set(sortKey, {
              time: formatTime(point.timestamp) as any,
              value: point.value,
              sortKey
            })
          }
          if (point.signal !== null && !uniqueSignal.has(sortKey)) {
            uniqueSignal.set(sortKey, {
              time: formatTime(point.timestamp) as any,
              value: point.signal,
              sortKey
            })
          }
        })

        const sortedMacd = Array.from(uniqueMacd.values())
            .sort((a, b) => a.sortKey - b.sortKey)
            .map(({ sortKey, ...rest }) => rest)
        macdSeriesRef.current.setData(sortedMacd)

        const sortedSignal = Array.from(uniqueSignal.values())
            .sort((a, b) => a.sortKey - b.sortKey)
            .map(({ sortKey, ...rest }) => rest)
        macdSignalSeriesRef.current.setData(sortedSignal)
    }

    // 5. Price Lines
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

    // Fit content
    chartRef.current.timeScale().fitContent()
    rsiChartRef.current?.timeScale().fitContent()
    macdChartRef.current?.timeScale().fitContent()
  }, [bundle])

  const latest = bundle.candles[bundle.candles.length - 1]
  const range = latest ? latest.high - latest.low : 0

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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

        <Paper
            sx={{
                p: { xs: 2, md: 2.5 },
                borderRadius: 4,
                border: '1px solid rgba(148,163,184,0.12)',
                background: 'linear-gradient(180deg, rgba(8,19,29,0.96), rgba(10,20,30,0.78))',
            }}
        >
            <Typography variant="caption" color="text.secondary">RSI (14)</Typography>
            <Box
                ref={rsiContainerRef}
                sx={{
                    height: 150,
                    borderRadius: 3,
                    overflow: 'hidden',
                    border: '1px solid rgba(148,163,184,0.1)',
                }}
            />
        </Paper>

        <Paper
            sx={{
                p: { xs: 2, md: 2.5 },
                borderRadius: 4,
                border: '1px solid rgba(148,163,184,0.12)',
                background: 'linear-gradient(180deg, rgba(8,19,29,0.96), rgba(10,20,30,0.78))',
            }}
        >
            <Typography variant="caption" color="text.secondary">MACD (12, 26, 9)</Typography>
            <Box
                ref={macdContainerRef}
                sx={{
                    height: 150,
                    borderRadius: 3,
                    overflow: 'hidden',
                    border: '1px solid rgba(148,163,184,0.1)',
                }}
            />
        </Paper>
    </Box>
  )
}

export type { ChartBundle }
export default StockDetailChart
