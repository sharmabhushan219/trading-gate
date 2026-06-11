import { useMemo, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ChartPage from './pages/ChartPage';
import JournalPage from './pages/JournalPage';
import PnLAnalyticsPage from './pages/PnLAnalyticsPage';
import AutoSellPage from './pages/AutoSellPage';
import WatchlistPage from './pages/WatchlistPage';
import StockDetailPage from './pages/StockDetailPage';
import BigMoneyPage from './pages/BigMoneyPage';
import PortfolioPage from './pages/PortfolioPage';
import AllStocksPage from './pages/AllStocksPage';
import HotStocksPage from './pages/HotStocksPage';
import GlobalPulsePage from './pages/GlobalPulsePage';
import RecommendationsPage from './pages/RecommendationsPage';
import NewsDeskPage from './pages/NewsDeskPage';
import MarketScoutPage from './pages/MarketScoutPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { AuthProvider } from './auth/AuthProvider';

const App = () => {
  const [mode] = useState<'dark' | 'light'>('dark');

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          background: {
            default: '#07111b',
            paper: '#0f172a',
          },
          primary: {
            main: '#2dd4bf',
            light: '#99f6e4',
            dark: '#0f766e',
          },
          secondary: {
            main: '#f59e0b',
          },
          text: {
            primary: '#e2e8f0',
            secondary: '#94a3b8',
          },
          error: {
            main: '#f87171',
          },
          warning: {
            main: '#fbbf24',
          },
          success: {
            main: '#34d399',
          },
        },
        typography: {
          fontFamily: '"IBM Plex Sans", "Segoe UI", sans-serif',
          h1: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif' },
          h2: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif' },
          h3: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif' },
          h4: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif' },
        },
        shape: {
          borderRadius: 18,
        },
        components: {
          MuiPaper: {
            styleOverrides: {
              root: {
                backgroundImage: 'none',
                boxShadow: '0 24px 60px rgba(2, 6, 23, 0.28)',
              },
            },
          },
          MuiCard: {
            styleOverrides: {
              root: {
                backgroundImage: 'none',
                boxShadow: '0 18px 36px rgba(2, 6, 23, 0.2)',
              },
            },
          },
          MuiButton: {
            styleOverrides: {
              root: {
                textTransform: 'none',
                borderRadius: 14,
                fontWeight: 700,
              },
            },
          },
        },
      }),
    [mode]
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Navigate to="/portfolio" replace />} />
            <Route path="/chart" element={<ChartPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/analytics" element={<PnLAnalyticsPage />} />
            <Route path="/auto-sell" element={<AutoSellPage />} />
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/stock/:symbol" element={<StockDetailPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/allstocks" element={<AllStocksPage />} />
            <Route path="/hotstocks" element={<HotStocksPage />} />
            <Route path="/bigmoney" element={<BigMoneyPage />} />
            <Route path="/global-pulse" element={<GlobalPulsePage />} />
            <Route path="/recommendations" element={<RecommendationsPage />} />
            <Route path="/news-desk" element={<NewsDeskPage />} />
            <Route path="/market-scout" element={<MarketScoutPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App
