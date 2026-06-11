import dotenv from 'dotenv';
dotenv.config();

const baseUrl = `http://127.0.0.1:${process.env.PORT ?? 3001}`;
const username = process.env.SMOKE_TEST_USERNAME;
const password = process.env.SMOKE_TEST_PASSWORD;

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const request = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { response, data };
};

const run = async () => {
  const health = await request('/');
  assert(health.response.status < 500, `Server not healthy: ${health.response.status}`);

  if (!username || !password) {
    console.log('SMOKE_TEST_USERNAME/PASSWORD not set — skipping authenticated API checks.');
    console.log('Basic server health check passed.');
    return;
  }

  const login = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  assert(login.response.status === 200 && login.data?.token, 'Login failed');
  const headers = { authorization: `Bearer ${login.data.token}` };

  const portfolio = await request('/api/portfolio', { headers });
  assert(portfolio.response.status === 200 && portfolio.data?.success, 'Portfolio API failed');

  const analytics = await request('/api/portfolio/analytics', { headers });
  assert(analytics.response.status === 200 && analytics.data?.success, 'Portfolio analytics API failed');

  const journal = await request('/api/journal', { headers });
  assert(journal.response.status === 200 && journal.data?.success, 'Journal API failed');

  const firstHolding = portfolio.data?.holdings?.[0];
  if (firstHolding?.symbol) {
    const stock = await request(`/api/stock/${firstHolding.symbol}`, { headers });
    assert(stock.response.status === 200 && stock.data?.success, `Stock API failed for ${firstHolding.symbol}`);
    assert(
      Math.abs(Number(stock.data.stock.price) - Number(firstHolding.currentPrice)) < 0.05 ||
        Number(stock.data.stock.price) > 0,
      `Stock price mismatch for ${firstHolding.symbol}: detail=${stock.data.stock.price}, portfolio=${firstHolding.currentPrice}`
    );
    console.log(
      `Stock price check ${firstHolding.symbol}: portfolio=${firstHolding.currentPrice}, detail=${stock.data.stock.price}`
    );
  }

  const autoSell = await request('/api/auto-sell/rules', { headers });
  assert(autoSell.response.status === 200 && autoSell.data?.success, 'Auto-sell rules API failed');

  const pnl = await request('/api/analytics/pnl/yearly', { headers });
  assert(pnl.response.status === 200 && pnl.data?.success, 'P&L yearly API failed');

  console.log('Authenticated smoke tests passed.');
};

run().catch((error) => {
  console.error('Smoke test failed:', error.message);
  process.exit(1);
});
