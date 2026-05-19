# Trade Gate - Project Documentation

## Table of Contents
1. [Project Overview](#project-overview)
2. [Architecture](#architecture)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Data Flow](#data-flow)
6. [Key Features](#key-features)
7. [API Endpoints](#api-endpoints)
8. [Frontend Components](#frontend-components)
9. [Backend Services](#backend-services)
10. [Integration Points](#integration-points)
11. [Deployment](#deployment)
12. [Troubleshooting](#troubleshooting)

---

## Project Overview

**Trade Gate** is a comprehensive Indian stock market trading and portfolio management system built with React (frontend) and Node.js/Hapi (backend). The application provides real-time market data, portfolio tracking, automated trading signals, AI-powered risk assessment, and market news aggregation.

### Key Objectives
- Provide real-time stock market data for Indian stocks (NSE/BSE)
- Enable portfolio tracking and management
- Automate trading signals and alerts
- Provide AI-powered risk assessment
- Aggregate market news and sentiment analysis

---

## Architecture

### System Architecture
```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│   Frontend      │         │   Backend       │         │  External APIs  │
│   (React)       │◄────────►│   (Node.js)     │◄────────►│  (Angel One)    │
│                 │  HTTP   │                 │  HTTP   │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                      │
                                      ▼
                              ┌─────────────────┐
                              │   Database      │
                              │   (In-Memory)   │
                              └─────────────────┘
```

### Component Architecture
- **Frontend**: React 18 with TypeScript, Material-UI, React Query
- **Backend**: Node.js with Hapi.js, TypeScript
- **Data Storage**: In-memory caching with 5-minute TTL
- **External Integration**: Angel One Smart API for market data

---

## Technology Stack

### Frontend
- **Framework**: React 18.3.1
- **Language**: TypeScript 5.6.2
- **Build Tool**: Vite 6.0.1
- **UI Library**: Material-UI (MUI) 6.1.6
- **State Management**: React Query (TanStack Query)
- **Routing**: React Router DOM
- **Charts**: Lightweight Charts
- **Styling**: CSS-in-JS (MUI)

### Backend
- **Runtime**: Node.js 22.11.0
- **Framework**: Hapi.js 21.3.10
- **Language**: TypeScript 5.6.2
- **API Client**: Axios
- **CORS**: Hapi CORS plugin

### Development Tools
- **Package Manager**: npm
- **Linting**: ESLint
- **Type Checking**: TypeScript Compiler

---

## Project Structure

### Frontend Structure
```
frontend/
├── src/
│   ├── auth/
│   │   └── AuthProvider.tsx          # Authentication context
│   ├── components/
│   │   ├── Charts/
│   │   │   ├── NiftyChart.tsx        # NIFTY index chart
│   │   │   ├── PerformanceAreaChart.tsx  # Performance visualization
│   │   │   └── StockDetailChart.tsx  # Individual stock chart
│   │   ├── ErrorBoundary.tsx         # Error handling
│   │   ├── auth/                     # Authentication components
│   │   ├── Gate/                     # Trading gate components
│   │   ├── Rules/                    # Trading rules components
│   │   └── monitor/                  # Monitoring components
│   ├── hooks/                       # Custom React hooks
│   ├── pages/                       # Page components
│   │   ├── AllStocksPage.tsx        # All stocks listing
│   │   ├── BigMoneyPage.tsx         # Big money tracking
│   │   ├── ChartPage.tsx            # Chart page
│   │   ├── GlobalPulsePage.tsx      # Global market pulse
│   │   ├── HotStocksPage.tsx        # Hot stocks alerts
│   │   ├── JournalPage.tsx          # Trading journal
│   │   ├── LandingPage.tsx          # Landing page
│   │   ├── LoginPage.tsx            # Login page
│   │   ├── MarketScoutPage.tsx      # Market scouting
│   │   ├── NewsDeskPage.tsx         # News aggregation
│   │   ├── PortfolioPage.tsx        # Portfolio dashboard
│   │   ├── RecommendationsPage.tsx  # AI recommendations
│   │   ├── RegisterPage.tsx         # Registration page
│   │   ├── StockDetailPage.tsx      # Stock details
│   │   └── WatchlistPage.tsx        # Watchlist management
│   ├── services/
│   │   └── gateApi.ts               # API service layer
│   ├── utils/
│   │   └── formatters.ts            # Utility functions
│   ├── App.tsx                      # Root component
│   └── main.tsx                     # Application entry
├── package.json
├── tsconfig.json
├── vite.config.ts
└── index.html
```

### Backend Structure
```
backend/
├── src/
│   ├── services/
│   │   ├── market/
│   │   │   ├── angel.service.ts     # Angel One API integration
│   │   │   ├── global-macro.service.ts  # Global macro data
│   │   │   ├── market-scout.service.ts   # Market scouting
│   │   │   └── news.service.ts      # News aggregation
│   │   ├── portfolio/
│   │   │   ├── automation.service.ts    # Trading automation
│   │   │   ├── portfolio.service.ts     # Portfolio management
│   │   │   └── stock-profile.service.ts  # Stock profiles
│   │   ├── report/
│   │   │   └── project-report.service.ts  # Project reports
│   │   └── ai/
│   │       └── risk-assessment.service.ts  # AI risk assessment
│   ├── server.ts                    # Main server file
│   └── types.ts                     # TypeScript types
├── package.json
└── tsconfig.json
```

---

## Data Flow

### 1. Stock Data Flow
```
Angel One API → Backend (Hapi) → Frontend (React Query) → UI Components
```

**Process:**
1. Backend fetches stock data from Angel One API
2. Data is cached in memory (5-minute TTL)
3. Frontend requests data via HTTP endpoints
4. React Query caches responses (configurable intervals)
5. Components display data with automatic refresh

### 2. Portfolio Data Flow
```
Broker API → Backend → Portfolio Service → Frontend → Portfolio Dashboard
```

**Process:**
1. Backend syncs portfolio from broker
2. Holdings and positions are processed
3. Analytics are calculated (P&L, win rate, etc.)
4. Frontend displays portfolio metrics
5. Auto-sell automation monitors holdings

### 3. Chart Data Flow
```
Angel One API → Candle Data Processing → Chart Components → Visualization
```

**Process:**
1. Backend fetches historical candle data
2. Technical indicators are calculated (EMA, RSI, MACD)
3. Data is deduplicated and sorted by timestamp
4. Chart components render with lightweight-charts
5. Support/resistance levels are displayed

---

## Key Features

### 1. Portfolio Management
- **Holdings Tracking**: Real-time tracking of stock holdings
- **P&L Calculation**: Automatic calculation of realized and unrealized P&L
- **Position Management**: Track open positions across different product types
- **Auto-Sell Automation**: Automated selling based on technical rules
- **Performance Analytics**: Win rate, expectancy, average win/loss metrics

### 2. Market Data
- **Real-time Prices**: Live stock prices from Angel One API
- **Historical Data**: Historical candle data for technical analysis
- **Technical Indicators**: EMA, RSI, MACD, support/resistance levels
- **Market Indices**: NIFTY 50, NIFTY 100, NIFTY 250, NIFTY 500
- **ATH Alerts**: All-time high breakout alerts

### 3. Trading Signals
- **Hot Stocks**: Real-time hot stock alerts
- **Market Scout**: Market scanning and opportunity identification
- **Recommendations**: AI-powered stock recommendations
- **Pattern Recognition**: Bullish/bearish pattern detection

### 4. AI Features
- **Risk Assessment**: Portfolio risk analysis
- **Recommendations**: AI-driven trading recommendations
- **Sentiment Analysis**: Market sentiment from news

### 5. News & Information
- **Market News**: Aggregated market news with impact analysis
- **Global Pulse**: Global market indicators
- **News Desk**: Curated news feed

---

## API Endpoints

### Stock Data Endpoints

#### GET /api/watchlist
Fetch stock watchlist with filtering and pagination.

**Query Parameters:**
- `index`: Filter by index (ALL, NIFTY50, NIFTY100, NIFTY250, NIFTY500)
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 50)

**Response:**
```json
{
  "stocks": [
    {
      "symbol": "RELIANCE",
      "name": "Reliance Industries",
      "price": 2450,
      "change": 25.5,
      "changePercent": 1.05,
      "volume": 15000000,
      "marketCap": "LARGE_CAP",
      "exchange": "NSE",
      "bullish": true,
      "nearATH": false
    }
  ],
  "totalCount": 500
}
```

#### GET /api/stock/{symbol}
Fetch detailed stock information.

**Response:**
```json
{
  "symbol": "RELIANCE",
  "name": "Reliance Industries",
  "price": 2450,
  "change": 25.5,
  "changePercent": 1.05,
  "volume": 15000000,
  "marketCap": "LARGE_CAP",
  "exchange": "NSE",
  "bullish": true,
  "nearATH": true,
  "high52Week": 2600,
  "candles": [...],
  "indicators": {
    "ema20": [...],
    "rsi": [...],
    "macd": [...]
  },
  "patterns": [...],
  "fundamental": {...}
}
```

#### GET /api/chart/{symbol}
Fetch chart data for a stock.

**Query Parameters:**
- `interval`: Time interval (1min, 5min, 15min, 30min, 1hour, 1day)
- `days`: Number of days of data

**Response:**
```json
{
  "candles": [
    {
      "timestamp": "2025-01-15T09:15:00Z",
      "open": 2425,
      "high": 2460,
      "low": 2420,
      "close": 2450
    }
  ]
}
```

### Portfolio Endpoints

#### GET /api/portfolio
Fetch portfolio data including holdings and analytics.

**Response:**
```json
{
  "holdings": [
    {
      "symbol": "RELIANCE",
      "name": "Reliance Industries",
      "quantity": 100,
      "avgPrice": 2400,
      "currentPrice": 2450,
      "investment": 240000,
      "currentValue": 245000,
      "pnl": 5000,
      "pnlPercent": 2.08
    }
  ],
  "metrics": {
    "totalInvestment": 1000000,
    "currentValue": 1050000,
    "totalPnL": 50000,
    "totalPnLPercent": 5.0,
    "standing": "PROFIT"
  },
  "summary": {
    "realisedPnL": 25000,
    "winRate": 65.0,
    "tradeCount": 20,
    "expectancy": 1250
  }
}
```

#### GET /api/positions
Fetch open positions.

**Response:**
```json
{
  "positions": [
    {
      "symbol": "RELIANCE",
      "name": "Reliance Industries",
      "quantity": 100,
      "buyPrice": 2400,
      "currentPrice": 2450,
      "pnl": 5000,
      "pnlPercent": 2.08,
      "productType": "CNC",
      "buyType": "LIMIT",
      "sellType": "MARKET"
    }
  ]
}
```

#### POST /api/sell
Execute sell order for a stock.

**Request Body:**
```json
{
  "symbol": "RELIANCE",
  "quantity": 50,
  "price": 2450
}
```

### AI Endpoints

#### POST /api/ai/risk/portfolio
Get AI-powered risk assessment for portfolio.

**Request Body:**
```json
{
  "holdings": [...],
  "marketData": {...},
  "userRiskTolerance": "moderate"
}
```

**Response:**
```json
{
  "success": true,
  "riskAssessment": {
    "overallRisk": "medium",
    "riskScore": 65,
    "portfolioMetrics": {
      "diversificationScore": 75,
      "concentrationRisk": 20,
      "volatilityRisk": 30,
      "liquidityRisk": 15
    },
    "recommendations": [
      "Consider diversifying across sectors",
      "Reduce exposure to high-volatility stocks"
    ]
  }
}
```

### News Endpoints

#### GET /api/news
Fetch market news with impact analysis.

**Response:**
```json
{
  "items": [
    {
      "headline": "NIFTY hits new all-time high",
      "summary": "Market sentiment positive...",
      "source": "Economic Times",
      "impact": "HIGH",
      "link": "https://...",
      "timestamp": "2025-01-15T10:30:00Z"
    }
  ]
}
```

### Automation Endpoints

#### GET /api/automation/runs
Fetch automation run history.

**Response:**
```json
{
  "runs": [
    {
      "id": 1,
      "stage": "PRE_CLOSE_SCAN",
      "timestamp": "2025-01-15T15:00:00Z",
      "status": "completed",
      "stocksScanned": 500,
      "alertsTriggered": 5
    }
  ]
}
```

---

## Frontend Components

### Chart Components

#### NiftyChart
- **Purpose**: Display NIFTY index chart with technical indicators
- **Features**:
  - Candlestick chart with EMA20 overlay
  - RSI indicator panel
  - MACD indicator panel
  - Support/resistance levels
  - Automatic data deduplication and sorting
- **Props**: candles, ema20, rsi, macd, resistance, support

#### PerformanceAreaChart
- **Purpose**: Display performance curves (realized/unrealized)
- **Features**:
  - Area chart with gradient fill
  - Date range labels
  - High/low markers
  - Responsive design
- **Props**: title, subtitle, data, color, height

#### StockDetailChart
- **Purpose**: Display detailed chart for individual stocks
- **Features**:
  - Candlestick chart with multiple indicators
  - EMA20, RSI, MACD panels
  - Pattern detection visualization
  - Automatic data deduplication and sorting
- **Props**: bundle (candles, indicators, patterns)

### Page Components

#### PortfolioPage
- **Purpose**: Main portfolio dashboard
- **Features**:
  - Holdings and positions display
  - Performance metrics
  - AI risk assessment
  - ATH alerts
  - Automation activity
  - Performance charts
- **Queries**: portfolio, positions, analytics, ATH alerts, news, automation runs

#### StockDetailPage
- **Purpose**: Detailed stock information
- **Features**:
  - Stock price and change
  - Technical indicators
  - Pattern information
  - Fundamentals
  - Chart visualization
- **Queries**: stock detail, chart data

#### AllStocksPage
- **Purpose**: Browse all available stocks
- **Features**:
  - Search and filtering
  - Market cap filter
  - Trend filter
  - Performance filter
  - Hot stocks integration
- **Queries**: watchlist, hot stocks

---

## Backend Services

### Market Services

#### Angel Service
- **Purpose**: Integration with Angel One Smart API
- **Key Functions**:
  - Fetch stock quotes
  - Get historical candle data
  - Fetch market indices
  - Get company profile
- **Authentication**: API key-based
- **Rate Limiting**: Handled by Angel One API

#### Global Macro Service
- **Purpose**: Fetch global macroeconomic indicators
- **Data Sources**: FRED API
- **Indicators**:
  - S&P 500
  - VIX (Volatility Index)
  - DEXINUS (USD/INR)
  - DCOILBRENTEU (Brent Crude)
- **Usage**: Market context and risk assessment

#### Market Scout Service
- **Purpose**: Market scanning and opportunity identification
- **Features**:
  - Sector analysis
  - Trend identification
  - Volume analysis
  - Price action analysis

#### News Service
- **Purpose**: Market news aggregation
- **Features**:
  - News fetching from multiple sources
  - Impact classification (HIGH/MEDIUM/LOW)
  - Sentiment analysis
  - Keyword filtering

### Portfolio Services

#### Portfolio Service
- **Purpose**: Portfolio management and analytics
- **Key Functions**:
  - Fetch portfolio from broker
  - Calculate P&L metrics
  - Generate performance reports
  - Track trade history

#### Automation Service
- **Purpose**: Trading automation
- **Key Functions**:
  - Pre-close market scan (3:00 PM)
  - Post-close confirmation (3:35 PM)
  - Auto-sell execution
  - Alert generation

#### Stock Profile Service
- **Purpose**: Build comprehensive stock profiles
- **Key Functions**:
  - Aggregate stock data
  - Calculate technical indicators
  - Identify patterns
  - Generate recommendations

### AI Services

#### Risk Assessment Service
- **Purpose**: AI-powered portfolio risk analysis
- **Key Functions**:
  - Calculate overall risk score
  - Analyze diversification
  - Assess concentration risk
  - Generate recommendations

---

## Integration Points

### Angel One API Integration
- **Authentication**: API key in environment variables
- **Endpoints Used**:
  - Stock quotes
  - Historical data
  - Company profile
  - Market indices
- **Error Handling**: Retry logic with exponential backoff
- **Caching**: 5-minute in-memory cache

### FRED API Integration
- **Purpose**: Global macroeconomic data
- **Authentication**: API key required
- **Data Refresh**: Daily
- **Usage**: Market context and risk assessment

### Broker Integration
- **Purpose**: Portfolio sync and order execution
- **Authentication**: OAuth-based
- **Data Sync**: Real-time
- **Order Execution**: Via broker API

---

## Deployment

### Frontend Deployment
1. **Build**: `npm run build`
2. **Output**: `dist/` directory
3. **Hosting**: Static file hosting (Vercel, Netlify, or nginx)
4. **Environment Variables**:
   - `VITE_API_URL`: Backend API URL

### Backend Deployment
1. **Build**: `npm run build`
2. **Output**: `dist/` directory
3. **Hosting**: Node.js hosting (Heroku, AWS, or VPS)
4. **Environment Variables**:
   - `ANGEL_ONE_API_KEY`: Angel One API key
   - `FRED_API_KEY`: FRED API key
   - `PORT`: Server port (default: 3001)
   - `CORS_ORIGIN`: Frontend URL

### Docker Deployment (Optional)
```dockerfile
# Frontend Dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 80
CMD ["npm", "run", "preview"]

# Backend Dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "run", "start"]
```

---

## Troubleshooting

### Common Issues

#### 1. Chart Not Displaying
**Symptom**: Blank chart area
**Causes**:
- Duplicate timestamps in candle data
- Unsorted data
- Missing data
**Solutions**:
- Check browser console for errors
- Verify data deduplication is working
- Ensure data is sorted by timestamp
- Check lightweight-charts version compatibility

#### 2. Stock Price Incorrect
**Symptom**: Stock price showing wrong value
**Causes**:
- Mock data being used instead of real API
- Cache not refreshed
- API key issues
**Solutions**:
- Verify Angel One API key is valid
- Check cache expiration (5 minutes)
- Ensure stock symbol is correct
- Check backend logs for API errors

#### 3. Portfolio Not Loading
**Symptom**: Portfolio page shows loading indefinitely
**Causes**:
- Broker connection issues
- Authentication failure
- Network issues
**Solutions**:
- Check broker API credentials
- Verify network connectivity
- Check backend logs for errors
- Ensure broker API is accessible

#### 4. Auto-Sell Not Working
**Symptom**: Auto-sell not executing
**Causes**:
- Automation not enabled
- Rules not configured
- Broker API issues
**Solutions**:
- Check automation configuration
- Verify sell rules are set
- Check broker API permissions
- Review automation run logs

#### 5. News Not Loading
**Symptom**: News section empty
**Causes**:
- News API issues
- Rate limiting
- Network issues
**Solutions**:
- Check news API status
- Verify rate limits
- Check network connectivity
- Review backend logs

### Debugging Tips

#### Frontend Debugging
1. Open browser DevTools (F12)
2. Check Console tab for errors
3. Check Network tab for API calls
4. Verify React Query cache status
5. Check component props and state

#### Backend Debugging
1. Check server logs
2. Verify API keys are valid
3. Test API endpoints directly
4. Check cache status
5. Verify external API connectivity

### Performance Optimization

#### Frontend
- Use React Query caching effectively
- Implement virtual scrolling for large lists
- Lazy load components
- Optimize chart rendering
- Use memoization for expensive calculations

#### Backend
- Implement proper caching strategies
- Use connection pooling for database
- Optimize API calls to external services
- Implement rate limiting
- Use compression for responses

---

## Security Considerations

### API Keys
- Never commit API keys to version control
- Use environment variables for sensitive data
- Rotate API keys regularly
- Use different keys for development and production

### Authentication
- Implement proper authentication flow
- Use secure token storage
- Implement token refresh logic
- Use HTTPS in production

### Data Validation
- Validate all user inputs
- Sanitize data from external APIs
- Implement rate limiting
- Use CORS properly

---

## Future Enhancements

### Planned Features
1. **Mobile App**: React Native mobile application
2. **Advanced Analytics**: More sophisticated portfolio analytics
3. **Social Features**: Community sharing and discussions
4. **Backtesting**: Strategy backtesting capabilities
5. **Paper Trading**: Virtual trading environment
6. **Multi-Broker Support**: Support for multiple brokers
7. **Advanced AI**: More sophisticated AI models
8. **Real-time Alerts**: Push notifications for alerts

### Technical Improvements
1. **Database**: Add persistent database (PostgreSQL/MongoDB)
2. **WebSocket**: Real-time data streaming
3. **Microservices**: Split backend into microservices
4. **CDN**: Use CDN for static assets
5. **Monitoring**: Add application monitoring (Sentry, Datadog)
6. **Testing**: Add comprehensive test suite
7. **CI/CD**: Implement continuous integration/deployment

---

## Conclusion

Trade Gate is a comprehensive stock market trading and portfolio management system designed for the Indian market. It provides real-time data, automated trading signals, AI-powered insights, and portfolio management capabilities. The system is built with modern technologies and follows best practices for scalability and maintainability.

For questions or support, please refer to the project repository or contact the development team.

---

**Document Version**: 1.0  
**Last Updated**: January 2025  
**Project**: Trade Gate  
**License**: Proprietary
