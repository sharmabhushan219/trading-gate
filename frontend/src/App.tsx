import { ThemeProvider, createTheme, CssBaseline } from '@mui/material'
import { Routes, Route } from 'react-router-dom'
import { useState, useMemo } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import TradingGate from './components/Gate/TradingGate'
import ChartPage from './pages/ChartPage'
import JournalPage from './pages/JournalPage'
// import TradingGate from './components/Gate/TradingGate'

const App = () => {
  const [mode] = useState<'dark' | 'light'>('dark')

  const theme = useMemo(() => createTheme({
    palette: {
      mode,
      background: {
        default: mode === 'dark' ? '#0a0a0a' : '#f5f5f5',
        paper: mode === 'dark' ? '#141414' : '#ffffff',
      }
    }
  }), [mode])

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<TradingGate />} />
          <Route path="/chart" element={<ChartPage />} />
          <Route path="/journal" element={<JournalPage />} />
        </Routes>
      </ErrorBoundary>
    </ThemeProvider>
  )
}

export default App