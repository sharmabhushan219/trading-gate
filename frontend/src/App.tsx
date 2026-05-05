import { ThemeProvider, createTheme, CssBaseline } from '@mui/material'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useMemo } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import TradingGate from './components/Gate/TradingGate'
import ChartPage from './pages/ChartPage'
import JournalPage from './pages/JournalPage'
import LoginPage from './pages/LoginPage'
import WatchlistPage from './pages/WatchlistPage'
import StockDetailPage from './pages/StockDetailPage'
import { AuthProvider } from './auth/AuthProvider'
import ProtectedRoute from './components/auth/ProtectedRoute'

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
      <AuthProvider>
        <ErrorBoundary>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<TradingGate />} />
              <Route path="/chart" element={<ChartPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/watchlist" element={<WatchlistPage />} />
              <Route path="/stock/:symbol" element={<StockDetailPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
