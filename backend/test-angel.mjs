import speakeasy from 'speakeasy';
import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

// Generate TOTP
const totp = speakeasy.totp({
  secret: process.env.ANGEL_TOTP_SECRET,
  encoding: 'base32'
});

// Login
const loginResponse = await axios.post(
  'https://apiconnect.angelbroking.com/rest/auth/angelbroking/user/v1/loginByPassword',
  {
    clientcode: process.env.ANGEL_CLIENT_ID,
    password: process.env.ANGEL_PIN,
    totp: totp
  },
  {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

const jwtToken = loginResponse.data.data.jwtToken;
console.log('✅ Login successful, token:', jwtToken);

// Get NIFTY quote
const quoteResponse = await axios.post(
  'https://apiconnect.angelbroking.com/rest/secure/angelbroking/market/v1/quote/',
  {
    mode: 'FULL',
    exchangeTokens: {
      NSE: ['99926000']  // NIFTY 50 token
    }
  },
  {
    headers: {
      'Authorization': `Bearer ${jwtToken}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

console.log('NIFTY Quote:', JSON.stringify(quoteResponse.data, null, 2));

// Get NIFTY 15min candles
const candleResponse = await axios.post(
  'https://apiconnect.angelbroking.com/rest/secure/angelbroking/historical/v1/getCandleData',
  {
    exchange: 'NSE',
    symboltoken: '99926000',
    interval: 'FIFTEEN_MINUTE',
    fromdate: '2026-03-19 09:15',
    todate: '2026-03-20 15:30'
  },
  {
    headers: {
      'Authorization': `Bearer ${jwtToken}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

console.log('Candles:', JSON.stringify(candleResponse.data, null, 2));


const scripMaster = await axios.get(
  'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json'
)

// Get all NIFTY options
const niftyOptions = scripMaster.data.filter(s =>
  s.name === 'NIFTY' &&
  s.instrumenttype === 'OPTIDX'
)

// Get unique expiries and find the nearest one
const today = new Date()

const expiries = [...new Set(niftyOptions.map(s => s.expiry))]

// Convert expiry strings to dates and find nearest
const nearestExpiry = expiries
  .map(exp => ({
    raw: exp,
    date: new Date(
      exp.slice(0, 2) + ' ' +    // day
      exp.slice(2, 5) + ' ' +    // month
      exp.slice(5)                // year
    )
  }))
  .filter(e => e.date >= today)  // only future expiries
  .sort((a, b) => a.date - b.date)[0] // nearest first

console.log('Nearest expiry:', nearestExpiry)

// Now find OTM strikes for nearest expiry
const currentPrice = 23114

const withStrike = niftyOptions
  .filter(s => s.expiry === nearestExpiry.raw)
  .map(s => ({
    ...s,
    strikePrice: parseFloat(s.strike) / 100
  }))

const otmCE = withStrike
  .filter(s => s.symbol.endsWith('CE') && s.strikePrice > currentPrice)
  .sort((a, b) => a.strikePrice - b.strikePrice)[0]

const otmPE = withStrike
  .filter(s => s.symbol.endsWith('PE') && s.strikePrice < currentPrice)
  .sort((a, b) => b.strikePrice - a.strikePrice)[0]

console.log('Nearest expiry:', nearestExpiry.raw)
console.log('First OTM CE:', JSON.stringify(otmCE, null, 2))
console.log('First OTM PE:', JSON.stringify(otmPE, null, 2))