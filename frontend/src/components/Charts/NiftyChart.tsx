import { useEffect, useRef } from 'react'
import { createChart, CandlestickSeries, LineSeries } from 'lightweight-charts'
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts'
import { useTheme } from '@mui/material/styles'
import { Box, Paper, Typography } from '@mui/material'

interface NiftyChartProps {
    candles: {
        timestamp: string
        open: number
        high: number
        low: number
        close: number
    }[]
    ema20: { timestamp: string; value: number }[]
    rsi: { timestamp: string; value: number }[]
    macd: { timestamp: string; value: number; signal: number | null }[]
    resistance: number
    support: number
}

const NiftyChart: React.FC<NiftyChartProps> = ({ candles, ema20, rsi, macd, resistance, support }) => {
    const theme = useTheme()
    const chartContainerRef = useRef<HTMLDivElement>(null)
    const chartRef = useRef<IChartApi | null>(null)
    const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
    const emaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
    const rsiContainerRef = useRef<HTMLDivElement>(null)
    const macdContainerRef = useRef<HTMLDivElement>(null)
    const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
    const macdSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
    const macdSignalSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
    const rsiChartRef = useRef<IChartApi | null>(null)
    const macdChartRef = useRef<IChartApi | null>(null)
    const priceLineRef = useRef<any[]>([])
    
    // Effect 1 — create chart once
    useEffect(() => {
        if (!chartContainerRef.current) return

        const handleResize = () => {
            if (chartRef.current && chartContainerRef.current) {
                chartRef.current.applyOptions({
                    width: chartContainerRef.current.clientWidth
                })
            }
            if (rsiChartRef.current && rsiContainerRef.current) {
                rsiChartRef.current.applyOptions({
                    width: rsiContainerRef.current.clientWidth
                })
            }
            if (macdChartRef.current && macdContainerRef.current) {
                macdChartRef.current.applyOptions({
                    width: macdContainerRef.current.clientWidth
                })
            }
        }

        const chart = createChart(chartContainerRef.current, {
            width: chartContainerRef.current.clientWidth,
            height: 450,
            layout: {
                background: { color: theme.palette.background.paper },
                textColor: theme.palette.text.primary,
            },
            grid: {
                vertLines: { color: 'rgba(255,255,255,0.05)' },
                horzLines: { color: 'rgba(255,255,255,0.05)' },
            },
            timeScale: {
                timeVisible: true,
                secondsVisible: false,
                lockVisibleTimeRangeOnResize: true,
            },
            localization: {
                timeFormatter: (businessDayOrUTCTimestamp: any) => {
                    const timestamp = businessDayOrUTCTimestamp as UTCTimestamp
                    const date = new Date(timestamp * 1000)
                    return date.toLocaleString('en-IN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        hour12: false,
                        minute: '2-digit',
                        second: '2-digit',
                    }).replace(/\//g, '-').replace(/,/g, '')
                },
            },
        })

        // RSI Chart
        if (rsiContainerRef.current) {
            const rsiChart = createChart(rsiContainerRef.current, {
                width: rsiContainerRef.current.clientWidth,
                height: 150,
                layout: {
                    background: { color: theme.palette.background.paper },
                    textColor: theme.palette.text.primary,
                },
                grid: {
                    vertLines: { color: 'rgba(255,255,255,0.05)' },
                    horzLines: { color: 'rgba(255,255,255,0.05)' },
                },
                timeScale: { timeVisible: true, secondsVisible: false },
                localization: {
                    timeFormatter: (businessDayOrUTCTimestamp: any) => {
                        const timestamp = businessDayOrUTCTimestamp as UTCTimestamp
                        const date = new Date(timestamp * 1000)
                        return date.toLocaleString('en-IN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            hour12: false,
                            minute: '2-digit',
                            second: '2-digit',
                        }).replace(/\//g, '-').replace(/,/g, '')
                    },
                },
            })

            const rsiSeries = rsiChart.addSeries(LineSeries, {
                color: '#9c27b0',
                lineWidth: 2,
            })

            // 50 level line
            rsiSeries.createPriceLine({
                price: 50,
                color: 'rgba(255,255,255,0.3)',
                lineWidth: 1,
                lineStyle: 2,
                title: '50',
            })

            rsiSeriesRef.current = rsiSeries
            rsiChartRef.current = rsiChart
        
        }

        // MACD Chart
        if (macdContainerRef.current) {
            const macdChart = createChart(macdContainerRef.current, {
                width: macdContainerRef.current.clientWidth,
                height: 150,
                layout: {
                    background: { color: theme.palette.background.paper },
                    textColor: theme.palette.text.primary,
                },
                grid: {
                    vertLines: { color: 'rgba(255,255,255,0.05)' },
                    horzLines: { color: 'rgba(255,255,255,0.05)' },
                },
                timeScale: { timeVisible: true, secondsVisible: false },
                localization: {
                    timeFormatter: (businessDayOrUTCTimestamp: any) => {
                        const timestamp = businessDayOrUTCTimestamp as UTCTimestamp
                        const date = new Date(timestamp * 1000)
                        return date.toLocaleString('en-IN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            hour12: false,
                            minute: '2-digit',
                            second: '2-digit',
                        }).replace(/\//g, '-').replace(/,/g, '')
                    },
                },
            })

            const macdSeries = macdChart.addSeries(LineSeries, {
                color: '#2196f3',
                lineWidth: 2,
            })

            const macdSignalSeries = macdChart.addSeries(LineSeries, {
                color: '#ff9800',
                lineWidth: 1,
            })

            macdSeriesRef.current = macdSeries
            macdSignalSeriesRef.current = macdSignalSeries
            macdChartRef.current = macdChart
        }

        // Candlestick series
        const candleSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
        })

        // EMA20 line
        const emaSeries = chart.addSeries(LineSeries, {
            color: '#ff9800',
            lineWidth: 2,
        })

        chartRef.current = chart
        candleSeriesRef.current = candleSeries
        emaSeriesRef.current = emaSeries

        window.addEventListener('resize', handleResize)

        return () => {
            window.removeEventListener('resize', handleResize)
            chart.remove()
            rsiChartRef.current?.remove()
            macdChartRef.current?.remove()
        }
    }, [theme.palette.background.paper, theme.palette.text.primary])

    // Effect 2 — update data
    useEffect(() => {
        if (!candleSeriesRef.current || !emaSeriesRef.current || !chartRef.current) return

        const formatTime = (ts: string) => {
            const isDailyOrHigher = ts.length === 10; // yyyy-mm-dd
            return isDailyOrHigher ? ts : ((new Date(ts).getTime() / 1000) as UTCTimestamp);
        }
        const parseSortKey = (ts: string) => new Date(ts).getTime()

        // Remove duplicate timestamps and ensure ascending order for candle data
        const uniqueCandles = new Map()
        candles.forEach(candle => {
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

        // Set candle data
        candleSeriesRef.current.setData(sortedCandles)

        // Remove duplicate timestamps and ensure ascending order for EMA20 data
        const uniqueEma = new Map()
        ema20.forEach(point => {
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

        // Set EMA20 data
        emaSeriesRef.current.setData(sortedEma)

        // Remove old price lines
        priceLineRef.current.forEach(line => {
            try {
                candleSeriesRef.current?.removePriceLine(line)
            } catch (e) {
                // ignore if already removed
            }
        })
        priceLineRef.current = []

        // Add new resistance line
        const resistanceLine = candleSeriesRef.current.createPriceLine({
            price: resistance,
            color: '#ef5350',
            lineWidth: 1,
            lineStyle: 0,
        })
        priceLineRef.current.push(resistanceLine)

        // Add new support line
        const supportLine = candleSeriesRef.current.createPriceLine({
            price: support,
            color: '#26a69a',
            lineWidth: 1,
            lineStyle: 0,
        })
        priceLineRef.current.push(supportLine)

        // RSI data - remove duplicate timestamps and ensure ascending order
        if (rsiSeriesRef.current) {
            const uniqueRsi = new Map()
            rsi.forEach(point => {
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

        // MACD data - remove duplicate timestamps and ensure ascending order
        if (macdSeriesRef.current && macdSignalSeriesRef.current) {
            const uniqueMacd = new Map()
            const uniqueMacdSignal = new Map()
            
            macd.forEach(point => {
                const sortKey = parseSortKey(point.timestamp)
                if (!uniqueMacd.has(sortKey)) {
                    uniqueMacd.set(sortKey, {
                        time: formatTime(point.timestamp) as any,
                        value: point.value,
                        sortKey
                    })
                }
                if (point.signal !== null && !uniqueMacdSignal.has(sortKey)) {
                    uniqueMacdSignal.set(sortKey, {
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

            const sortedMacdSignal = Array.from(uniqueMacdSignal.values())
                .sort((a, b) => a.sortKey - b.sortKey)
                .map(({ sortKey, ...rest }) => rest)
            macdSignalSeriesRef.current.setData(sortedMacdSignal)
        }

        // Fit content to view
        chartRef.current.timeScale().fitContent()
        rsiChartRef.current?.timeScale().fitContent()
        macdChartRef.current?.timeScale().fitContent()

    }, [candles, ema20, rsi, macd, resistance, support])

    return (
        <Box>
            <Paper elevation={3} sx={{ p: 2, mb: 1 }}>
                <Typography variant="caption" color="text.secondary">Price with EMA20</Typography>
                <div ref={chartContainerRef} style={{ height: '450px' }} />
            </Paper>

            {/* RSI Panel */}
            <Paper elevation={3} sx={{ p: 2, mb: 1 }}>
                <Typography variant="caption" color="text.secondary">RSI (14)</Typography>
                <div ref={rsiContainerRef} style={{ height: '150px' }} />
            </Paper>

            {/* MACD Panel */}
            <Paper elevation={3} sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary">MACD (12,26,9)</Typography>
                <div ref={macdContainerRef} style={{ height: '150px' }} />
            </Paper>
        </Box>
    )
}

export default NiftyChart