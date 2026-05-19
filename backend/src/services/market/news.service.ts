import axios from 'axios';
import { createHash } from 'crypto';
import MarketNewsModel from '../../models/market-news.model.js';

interface FeedSource {
  name: string;
  url: string;
  category: string;
}

const FEEDS: FeedSource[] = [
  {
    name: 'SEBI',
    url: 'https://www.sebi.gov.in/sebirss.xml',
    category: 'regulation',
  },
  {
    name: 'Mint Markets',
    url: 'https://www.livemint.com/rss/markets',
    category: 'markets',
  },
  {
    name: 'Moneycontrol Markets',
    url: 'https://www.moneycontrol.com/rss/MCtopnews.xml',
    category: 'markets',
  },
];

const FALLBACK_NEWS = [
  {
    id: 'fallback-rbi',
    headline: 'Track RBI liquidity, policy commentary, and bond-yield shifts after market hours',
    summary:
      'When live feeds are unavailable, the desk stays active with high-priority placeholders focused on the biggest Indian market movers.',
    link: 'https://www.rbi.org.in/',
    source: 'Trade Gate Fallback',
    category: 'macro',
    impact: 'HIGH' as const,
    publishedAt: new Date().toISOString(),
  },
  {
    id: 'fallback-earnings',
    headline: 'Review upcoming earnings, guidance cuts, and management commentary before the next session',
    summary:
      'Results season frequently resets momentum leadership in India, especially in banks, IT, autos, and industrials.',
    link: 'https://www.nseindia.com/companies-listing/corporate-filings-financial-results',
    source: 'Trade Gate Fallback',
    category: 'earnings',
    impact: 'MEDIUM' as const,
    publishedAt: new Date().toISOString(),
  },
  {
    id: 'fallback-global',
    headline: 'Watch crude, USD/INR, and overnight US market risk tone for the next Indian open',
    summary:
      'Cross-market pressure often reaches Indian equities through foreign flows, importer margins, and index-level sentiment.',
    link: 'https://www.nseindia.com/',
    source: 'Trade Gate Fallback',
    category: 'markets',
    impact: 'MEDIUM' as const,
    publishedAt: new Date().toISOString(),
  },
];

const decodeHtml = (value: string) =>
  value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();

const readTag = (input: string, tag: string) => {
  const match = input.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? decodeHtml(match[1]) : '';
};

const inferImpact = (headline: string, category: string) => {
  const text = `${headline} ${category}`.toLowerCase();

  if (
    /sebi|rbi|fed|inflation|gdp|budget|policy|fii|dii|earnings|oil|war|tariff|tax/.test(text)
  ) {
    return 'HIGH' as const;
  }

  if (/nifty|sensex|rupee|ipo|results|rates|bank|crude/.test(text)) {
    return 'MEDIUM' as const;
  }

  return 'LOW' as const;
};

const hashLink = (link: string) => createHash('sha256').update(link).digest('hex');

const sanitizeDate = (dateString: string | null | undefined): Date => {
  if (!dateString) {
    return new Date();
  }

  // Try to parse the date string
  let parsed = new Date(dateString);

  // If invalid date, try alternative parsing for format like "15 May, 2026 +0530"
  if (isNaN(parsed.getTime())) {
    try {
      // Remove the timezone part and try parsing
      const dateWithoutTimezone = dateString.replace(/\s*[+-]\d{4}$/, '').trim();
      parsed = new Date(dateWithoutTimezone);
    } catch (e) {
      // If still invalid, return current date
      console.warn(`⚠️ Invalid date string: "${dateString}", using current timestamp`);
      return new Date();
    }
  }

  // If still invalid after trying alternative parsing, return current date
  if (isNaN(parsed.getTime())) {
    console.warn(`⚠️ Invalid date string: "${dateString}", using current timestamp`);
    return new Date();
  }

  return parsed;
};

class NewsService {
  private lastRefresh = 0;
  private readonly refreshTtlMs = 15 * 60 * 1000;

  async refreshIfStale() {
    if (Date.now() - this.lastRefresh < this.refreshTtlMs) {
      return;
    }

    await this.refresh();
  }

  async refresh() {
    try {
      const responses = await Promise.allSettled(
        FEEDS.map(async (feed) => {
          const response = await axios.get<string>(feed.url, {
            responseType: 'text',
            timeout: 10000,
            headers: {
              'User-Agent': 'trade-gate/1.0',
            },
          });

          return { feed, xml: response.data };
        })
      );

      for (const response of responses) {
        if (response.status !== 'fulfilled') {
          continue;
        }

        const { feed, xml } = response.value;
        const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];

        for (const item of items.slice(0, 12)) {
          const link = readTag(item, 'link');
          const headline = readTag(item, 'title');

          if (!link || !headline) {
            continue;
          }

          await MarketNewsModel.upsert({
            link,
            linkHash: hashLink(link),
            headline,
            summary: readTag(item, 'description'),
            source: feed.name,
            category: feed.category,
            impact: inferImpact(headline, feed.category),
            publishedAt: sanitizeDate(readTag(item, 'pubDate')),
          });
        }
      }

      this.lastRefresh = Date.now();
    } catch (error) {
      console.error('⚠️ Market news refresh failed, keeping fallback news available:', error);
    }
  }

  async getLatest(limit = 18) {
    try {
      await this.refreshIfStale();

      const items = await MarketNewsModel.findAll({
        order: [['publishedAt', 'DESC']],
        limit,
      });

      if (items.length === 0) {
        return FALLBACK_NEWS.slice(0, limit);
      }

      return items.map((item) => ({
        id: item.id,
        headline: item.headline,
        summary: item.summary,
        link: item.link,
        source: item.source,
        category: item.category,
        impact: item.impact,
        publishedAt: item.publishedAt,
      }));
    } catch (error) {
      console.error('⚠️ Market news lookup failed, serving fallback items:', error);
      return FALLBACK_NEWS.slice(0, limit);
    }
  }
}

export default new NewsService();
