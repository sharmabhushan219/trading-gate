import { useState, useMemo } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ChartPage from './pages/ChartPage';
import JournalPage from './pages/JournalPage';
import WatchlistPage from './pages/WatchlistPage';
import StockDetailPage from './pages/StockDetailPage';
import BigMoneyPage from './pages/BigMoneyPage';
import PortfolioPage from './pages/PortfolioPage';
import AllStocksPage from './pages/AllStocksPage';
import HotStocksPage from './pages/HotStocksPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { AuthProvider } from './auth/AuthProvider';

const App = () => {
  const [mode] = useState<'dark' | 'light'>('dark');

  const theme = useMemo(() => createTheme({
    palette: {
      mode,
      background: {
        default: '#0a0a0a',
        paper: '#141414',
      },
      primary: {
        main: '#c0c0c0', // Silver
        light: '#e8e8e8',
        dark: '#808080',
      },
      secondary: {
        main: '#b87333', // Bronze
      },
      text: {
        primary: '#e0e0e0',
        secondary: '#a0a0a0',
      },
    },
    typography: {
      fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    },
    components: {
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'linear-gradient(145deg, #141414 0%, #1a1a1a 100%)',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(192, 192, 192, 0.1)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            backgroundImage: 'linear-gradient(145deg, #1a1a1a 0%, #222222 100%)',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
            border: '1px solid rgba(192, 192, 192, 0.2)',
          },
          contained: {
            backgroundImage: 'linear-gradient(145deg, #26a69a 0%, #1e8e8e 100%)',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundImage: 'linear-gradient(145deg, #141414 0%, #1a1a1a 100%)',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(192, 192, 192, 0.1)',
          },
        },
      },
    },
  }), [mode]);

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
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/stock/:symbol" element={<StockDetailPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/allstocks" element={<AllStocksPage />} />
            <Route path="/hotstocks" element={<HotStocksPage />} />
            <Route path="/bigmoney" element={<BigMoneyPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App
