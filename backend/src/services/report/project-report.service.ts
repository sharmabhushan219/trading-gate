const wrapLines = (text: string, width = 92) => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > width) {
      if (current) {
        lines.push(current);
      }
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
};

const escapePdf = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const createPdfBuffer = (title: string, rawLines: string[]) => {
  const pageHeight = 792;
  const top = 760;
  const lineHeight = 14;
  const maxLinesPerPage = 48;
  const lines = rawLines.flatMap((line) => (line ? wrapLines(line) : ['']));
  const pages: string[][] = [];

  for (let index = 0; index < lines.length; index += maxLinesPerPage) {
    pages.push(lines.slice(index, index + maxLinesPerPage));
  }

  const fontObjectId = 3 + pages.length * 2;
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  pageObjectIds.push(...pages.map((_, index) => 3 + index * 2));
  objects[2] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;

  pages.forEach((pageLines, pageIndex) => {
    const pageObjectId = 3 + pageIndex * 2;
    const contentObjectId = pageObjectId + 1;
    const streamLines = [
      'BT',
      `/F1 10 Tf`,
      `50 ${top} Td`,
      ...pageLines.map((line, lineIndex) => {
        if (lineIndex === 0) {
          return `(${escapePdf(line)}) Tj`;
        }
        return `0 -${lineHeight} Td (${escapePdf(line)}) Tj`;
      }),
      'ET',
    ];
    const stream = streamLines.join('\n');

    objects[pageObjectId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ${pageHeight}] /Resources << /Font << /F1 ${fontObjectId} 0 R >> >> /Contents ${contentObjectId} 0 R >>`;
    objects[contentObjectId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  objects[fontObjectId] = `<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];

  for (let id = 1; id < objects.length; id += 1) {
    if (!objects[id]) {
      continue;
    }
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += `0000000000 65535 f \n`;

  for (let id = 1; id < objects.length; id += 1) {
    const offset = offsets[id] ?? 0;
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'binary');
};

class ProjectReportService {
  getSummaryLines() {
    return [
      'Trade Gate Build Summary',
      '',
      `Generated: ${new Date().toISOString()}`,
      '',
      'Major changes delivered:',
      '1. Automated exit framework for Indian holdings using a 3:00 PM IST pre-close scan and a 3:35 PM close-confirmation pass so the close-below-yesterday-low rule matches NSE market structure.',
      '2. Sell journal with realised P&L, CSV export, behavioral analytics, realised and unrealised curves, and current standing.',
      '3. Redesigned holdings dashboard with denser cards, automation activity, ATH alerting, and integrated market intelligence.',
      '4. 24x7 market news pipeline with cached feeds and a dedicated news surface approach so intelligence remains visible even after market hours.',
      '5. Cross-market Global Pulse dashboard tracking US equities, VIX, Brent, USD/INR, the dollar, and rates for India-specific implications.',
      '6. Recommendations page inspired by fund-manager playbooks and tied to the current portfolio, journal metrics, and macro regime.',
      '7. Market Scout Agent that ranks stocks across categories such as fundamentals, momentum, and low-PE large-caps.',
      '',
      'Key issues faced and how they were fixed:',
      '1. The original 3 PM close-rule request conflicted with NSE cash-market timing because the official close is 3:30 PM IST. The fix was a two-stage workflow that scans at 3 PM and confirms after the close.',
      '2. Journal Lab could crash into a blank page when the API returned an error-shaped payload. The fix was to guard success checks and preserve navigation controls in loading and failure states.',
      '3. Angel order and candle workflows needed more reliable symbol resolution. The fix was a scrip-master-driven instrument resolver.',
      '4. Minute-exact scheduling risked missing a scan depending on server start time. The fix was to check every 15 seconds and deduplicate executed slots.',
      '5. Portfolio tracking originally lacked persistent sell history and snapshot history. The fix was to add dedicated models for journal entries, snapshots, auto-sell runs, and market news.',
      '',
      'Resources consulted:',
      '1. NSE market timings: https://www.nseindia.com/static/market-data/market-timings',
      '2. FRED macro series used for global context: https://fred.stlouisfed.org/series/SP500 , https://fred.stlouisfed.org/series/VIXCLS , https://fred.stlouisfed.org/series/DEXINUS , https://fred.stlouisfed.org/series/DCOILBRENTEU',
      '3. Koyfin product references for dashboards and market workflows: https://www.koyfin.com/features/',
      '4. Sharesight reporting and portfolio insights references: https://www.sharesight.com/eu/features/',
      '5. Delta portfolio intelligence references: https://delta.app/en/features',
      '6. TrendSpider scanner, alerts, and strategy-tooling references: https://trendspider.com/',
      '7. Chartlog journaling references: https://www.chartlog.com/',
      '8. Market-news feed references: SEBI RSS https://www.sebi.gov.in/rss.html and Mint RSS https://www.livemint.com/rss/',
      '',
      'How these solutions help you:',
      '1. Exit discipline becomes enforceable instead of discretionary.',
      '2. You can separate realised skill from mark-to-market noise.',
      '3. News and macro monitoring stay useful outside market hours.',
      '4. Cross-market context can reduce bad trades taken against the global tape.',
      '5. Category-based scouting helps turn a broad market into a shorter, actionable watchlist.',
      '6. Fund-manager-style recommendations help prioritize the next highest-ROI upgrades to your process.',
    ];
  }

  buildPdf() {
    return createPdfBuffer('Trade Gate Build Summary', this.getSummaryLines());
  }
}

export default new ProjectReportService();
