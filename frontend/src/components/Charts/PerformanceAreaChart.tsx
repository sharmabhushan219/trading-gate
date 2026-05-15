import { Box, Typography } from '@mui/material'

export interface PerformanceAreaPoint {
  date: string
  value: number
}

interface PerformanceAreaChartProps {
  title: string
  subtitle?: string
  data: PerformanceAreaPoint[]
  color: string
  height?: number
}

const getBounds = (values: number[]) => {
  const min = Math.min(...values)
  const max = Math.max(...values)

  if (min === max) {
    return {
      min: min - 1,
      max: max + 1,
    }
  }

  return { min, max }
}

const toCurrency = (value: number) =>
  value.toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  })

const PerformanceAreaChart = ({
  title,
  subtitle,
  data,
  color,
  height = 180,
}: PerformanceAreaChartProps) => {
  if (data.length === 0) {
    return (
      <Box
        sx={{
          minHeight: height,
          borderRadius: 3,
          border: '1px solid rgba(148, 163, 184, 0.14)',
          background: 'linear-gradient(180deg, rgba(15,23,42,0.9), rgba(15,23,42,0.55))',
          p: 2.5,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {title}
          </Typography>
          {subtitle ? (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          ) : null}
        </Box>
        <Typography variant="body2" color="text.secondary">
          Not enough history yet.
        </Typography>
      </Box>
    )
  }

  const values = data.map((point) => point.value)
  const { min, max } = getBounds(values)
  const width = 360
  const chartHeight = height - 54

  const points = data.map((point, index) => {
    const x = data.length === 1 ? width / 2 : (index / (data.length - 1)) * width
    const y = chartHeight - ((point.value - min) / (max - min)) * chartHeight
    return { x, y, point }
  })

  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${chartHeight} L ${points[0].x} ${chartHeight} Z`
  const latest = data[data.length - 1]
  const gradientId = `${title.replace(/\s+/g, '-').toLowerCase()}-gradient`

  return (
    <Box
      sx={{
        minHeight: height,
        borderRadius: 3,
        border: '1px solid rgba(148, 163, 184, 0.14)',
        background: 'linear-gradient(180deg, rgba(15,23,42,0.96), rgba(15,23,42,0.58))',
        p: 2.5,
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1.5 }}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {title}
          </Typography>
          {subtitle ? (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          ) : null}
        </Box>
        <Box sx={{ textAlign: 'right' }}>
          <Typography variant="h6" fontWeight={700} color={color}>
            ₹{toCurrency(latest.value)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Latest
          </Typography>
        </Box>
      </Box>
      <svg viewBox={`0 0 ${width} ${chartHeight + 28}`} width="100%" height={chartHeight + 28} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" y1={chartHeight} x2={width} y2={chartHeight} stroke="rgba(148,163,184,0.2)" />
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.length > 1 ? (
          <>
            <text x="0" y={chartHeight + 18} fill="rgba(148,163,184,0.8)" fontSize="11">
              {data[0].date}
            </text>
            <text x={width} y={chartHeight + 18} fill="rgba(148,163,184,0.8)" fontSize="11" textAnchor="end">
              {data[data.length - 1].date}
            </text>
          </>
        ) : null}
      </svg>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.75 }}>
        <Typography variant="caption" color="text.secondary">
          Low: ₹{toCurrency(min)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          High: ₹{toCurrency(max)}
        </Typography>
      </Box>
    </Box>
  )
}

export default PerformanceAreaChart
