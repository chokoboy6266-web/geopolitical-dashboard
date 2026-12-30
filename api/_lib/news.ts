// @ts-nocheck
const GOOGLE_NEWS = 'https://news.google.com/rss';
const EDITION = 'hl=en-US&gl=US&ceid=US:en';

// Google's World page also carries small local sites, so only well-known newsrooms are used from it
const ALLOWED_SOURCE_NAMES = [
  'reuters', 'ap news', 'bbc', 'guardian', 'al jazeera', 'new york times', 'washington post',
  'wall street journal', 'bloomberg', 'financial times', 'cnn', 'npr', 'pbs', 'nbc news', 'cbs news',
  'abc news', 'politico', 'axios', 'the economist', 'france 24', 'dw', 'euronews', 'press trust of india',
  'times of israel', 'south china morning post', 'japan times', 'kyiv independent', 'globe and mail'
];

function isAllowedSource(sourceName: string): boolean {
  return ALLOWED_SOURCE_NAMES.some(name => new RegExp(`\\b${name}\\b`, 'i').test(sourceName));
}

const HUB_PAGE_PATTERNS = [
  /\bnews\s*\|/i,
  /latest.*(stories|news)/i,
  /news (&|and) updates/i,
  /^(world|india|china|business|sport|technology) news\b/i,
  /\bpage\s+\d+\s+of\s+\d+/i,
  /\blive streaming\b/i,
  /^news live\b/i
];

function isRealArticle(title: string): boolean {
  return !HUB_PAGE_PATTERNS.some(pattern => pattern.test(title));
}

const decode = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

function parseRssItems(xml: string) {
  return xml.split('<item>').slice(1).map(item => {
    const titleMatch = item.match(/<title[^>]*>(.*?)<\/title>/i);
    const linkMatch = item.match(/<link[^>]*>(.*?)<\/link>/i);
    const sourceMatch = item.match(/<source[^>]*url=["'](.*?)["'][^>]*>(.*?)<\/source>/i);
    const pubDateMatch = item.match(/<pubDate[^>]*>(.*?)<\/pubDate>/i);

    const title = decode(titleMatch ? titleMatch[1] : '').trim();
    const linkMatchUrl = (linkMatch ? linkMatch[1] : '').trim();
    const sourceName = decode(sourceMatch ? sourceMatch[2] : 'Global Source').trim();
    const pubDate = pubDateMatch ? Date.parse(pubDateMatch[1]) : NaN;

    // Note: <source url="..."> is the publisher's homepage, not the article - always use <link> for the actual story.
    return { title, link: linkMatchUrl, source: sourceName, site: sourceMatch ? sourceMatch[1] : '', pubDate: isNaN(pubDate) ? 0 : pubDate };
  }).filter(item => item.title && item.link && isRealArticle(item.title));
}

// Throws when Google refuses (it answers 429 to too many requests), so a blocked feed isn't mistaken
// for a day without news.
async function fetchRss(path: string) {
  const res = await fetch(`${GOOGLE_NEWS}/${path}${path.includes('?') ? '&' : '?'}${EDITION}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Google News answered ${res.status}`);
  return parseRssItems(await res.text());
}

export const searchNews = (query: string) => fetchRss(`search?q=${encodeURIComponent(query)}`);

// Google News' World page, freshest first
export async function fetchNewsItems() {
  const items = await fetchRss('headlines/section/topic/WORLD');
  return items.filter(item => isAllowedSource(item.source)).sort((a, b) => b.pubDate - a.pubDate);
}

// Picks up to `count` unposted items, favoring sources that haven't dominated recent posts
// and never repeating a source within the same batch unless there's no alternative left.
export function selectDiverseNews(
  items: { title: string; link: string; source: string }[],
  postedTitles: Set<string>,
  recentSources: string[],
  count: number
): { title: string; link: string; source: string }[] {
  const unposted = items.filter(item => !postedTitles.has(item.title));
  if (unposted.length === 0) return [];

  const overuseCounts = new Map<string, number>();
  for (const source of recentSources.slice(0, 12)) {
    const key = source.toLowerCase();
    overuseCounts.set(key, (overuseCounts.get(key) || 0) + 1);
  }
  const overused = new Set([...overuseCounts.entries()].filter(([, n]) => n >= 2).map(([key]) => key));

  const preferred = unposted.filter(item => !overused.has(item.source.toLowerCase()));
  const pool = preferred.length > 0 ? preferred : unposted;

  const selected: { title: string; link: string; source: string }[] = [];
  const usedThisBatch = new Set<string>();
  for (const item of pool) {
    if (selected.length >= count) break;
    const key = item.source.toLowerCase();
    if (usedThisBatch.has(key)) continue;
    usedThisBatch.add(key);
    selected.push(item);
  }
  if (selected.length < count) {
    for (const item of unposted) {
      if (selected.length >= count) break;
      if (selected.includes(item)) continue;
      selected.push(item);
    }
  }
  return selected;
}
