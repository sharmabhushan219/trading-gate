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
          publishedAt: new Date(readTag(item, 'pubDate') || Date.now()),
        });
      }
    }

    this.lastRefresh = Date.now();
  }

  async getLatest(limit = 18) {
    await this.refreshIfStale();

    const items = await MarketNewsModel.findAll({
      order: [['publishedAt', 'DESC']],
      limit,
    });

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
  }
}

export default new NewsService();
