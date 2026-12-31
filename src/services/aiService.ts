import { COUNTRIES, countriesIn } from '../countries';

export type ThreatCategory = 'security' | 'energy' | 'technology' | 'diplomacy';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface CountryView {
  country: string;
  outlet: string;
  ownership?: string; // Set when a government runs or funds the outlet
  title: string;
  link: string;
  framing: string;
}

export interface Signal {
  article: Article;
  id: string;
  summary: string;
  date: string;
  takeaway: string;
  sourceUrl: string;
  source: string;
  region: string;
  coordinates?: Coordinates; // Missing when no country is known, so the story stays off the map
  category: ThreatCategory;
  connections: Coordinates[];
}

// Only for stories saved before the AI chose the category
const getCategoryFromText = (title: string): ThreatCategory => {
  const text = title.toLowerCase();
  if (
    text.includes("cyber") ||
    text.includes("semiconductor") ||
    text.includes("chip") ||
    text.includes("ai ") ||
    text.includes("digital") ||
    text.includes("technology") ||
    text.includes("telecom") ||
    text.includes("satellite") ||
    text.includes("quantum") ||
    text.includes("software")
  ) {
    return "technology";
  }
  if (
    text.includes("oil") ||
    text.includes("gas") ||
    text.includes("energy") ||
    text.includes("trade") ||
    text.includes("tariff") ||
    text.includes("supply chain") ||
    text.includes("economic") ||
    text.includes("shipping") ||
    text.includes("ports") ||
    text.includes("sanctions") ||
    text.includes("grain") ||
    text.includes("crude")
  ) {
    return "energy";
  }
  if (
    text.includes("summit") ||
    text.includes("treaty") ||
    text.includes("accord") ||
    text.includes("talks") ||
    text.includes("diplomatic") ||
    text.includes("alliance") ||
    text.includes("relations") ||
    text.includes("partnership") ||
    text.includes("ambassador") ||
    text.includes("visit")
  ) {
    return "diplomacy";
  }
  return "security";
};

// Google News titles end in " - Source", which is shown separately
export const withoutSource = (title: string): string => title.replace(/ - [^-]+$/, '');

const coordinatesOf = (country: string): Coordinates => {
  const [lat, lng] = COUNTRIES[country];
  return { lat, lng };
};

const mapArticleToSignal = (article: Article): Signal => {
  // Without a saved country, it is read from the headline. The " - Source" suffix is
  // dropped first, otherwise "The Times of India" would put every one of its stories in India.
  const [place, ...others] = article.country
    ? [countriesIn(article.country)[0], ...(article.connections || []).flatMap(countriesIn)]
    : countriesIn(withoutSource(article.title));

  return {
    article,
    id: article.id,
    summary: article.title,
    date: article.date,
    takeaway: article.keyTakeaway || (article.telegramAnalysis && article.telegramAnalysis.substring(0, 150) + "..."),
    sourceUrl: article.sourceUrl,
    source: article.source,
    region: place || 'Global',
    coordinates: place ? coordinatesOf(place) : undefined,
    category: article.category || getCategoryFromText(article.title),
    connections: place ? others.filter(country => country !== place).map(coordinatesOf) : []
  };
};

// Stories in the same country are arranged in a tight spiral around it, so they don't stack into
// one dot and don't drift into the sea.
const toSignals = (articles: Article[]): Signal[] => {
  const countByRegion: Record<string, number> = {};
  return articles.map(article => {
    const signal = mapArticleToSignal(article);
    if (!signal.coordinates) return signal;
    const n = countByRegion[signal.region] = (countByRegion[signal.region] ?? -1) + 1;
    const distance = 1.8 * Math.sqrt(n);
    const angle = n * 2.4; // Golden angle in radians, which spaces the dots evenly
    return {
      ...signal,
      coordinates: {
        lat: signal.coordinates.lat + distance * Math.sin(angle),
        lng: signal.coordinates.lng + distance * Math.cos(angle)
      }
    };
  });
};

export interface Article {
  id: string;
  title: string;
  date: string;
  source: string;
  sourceUrl: string;
  telegramAnalysis: string;
  fullArticle: string;
  // Chosen by the AI when the story is saved. Stories from before 2027 don't have these.
  keyTakeaway?: string;
  country?: string;
  connections?: string[];
  category?: ThreatCategory;
  risk?: number;
  riskReason?: string;
  topic?: string;
  coverage?: CountryView[];
  agree?: string;
  differ?: string;
}

const mockArticles: Article[] = [
  {
    id: "art_example_1",
    title: "Navigating the New Axis: India's Strategic Balancing in Eurasia",
    date: new Date().toISOString(),
    source: "GeoStrat Research",
    sourceUrl: "https://t.me/IndiaWorldIntel",
    telegramAnalysis: "India's strategic autonomy remains key as Eurasian power dynamics shift. A realist assessment of India's posture amidst the China-Russia axis.",
    fullArticle: `
# Executive Summary
The shifting axis in Eurasia presents a double-edged sword for New Delhi. As Moscow and Beijing forge closer ties, India must recalibrate its continental security posture while reinforcing its maritime partnerships.

# Strategic Implications
India's realist foreign policy is centered on multipolarity. By maintaining strategic relationships with both Russia and Western partners, India acts as a stabilizing pole. However, the depth of the China-Russia strategic partnership forces India to accelerate domestic defense modernization and diversify key supply chains.

# Economic & Resource Reality
Energy security remains the cornerstone of India's Eurasian outreach. Importing Russian crude at discounted rates has insulated the Indian economy from global inflation, but long-term transit corridors like the International North-South Transport Corridor (INSTC) must be fast-tracked to bypass volatile maritime checkpoints.

# The Path Ahead
New Delhi must continue its pragmatism—combining tactical alignment on energy with absolute deterrence on the Himalayan border. Strategic independence is not isolation; it is the freedom to choose partnerships that maximize national interest.
    `.trim()
  }
];

export interface Headline {
  title: string;
  link: string;
  source: string;
  date: string;
}

// Empty when the news is busy: the library then shows the saved articles alone
export const fetchHeadlines = async (): Promise<Headline[]> => {
  try {
    const response = await fetch('/api/latest', { signal: AbortSignal.timeout(6000) });
    return response.ok ? (await response.json()).headlines : [];
  } catch {
    return [];
  }
};

const MAP_DAYS = 7;
const MIN_ON_MAP = 10;

// The past week's stories for the map: live headlines plus our own articles, newest first. When
// there is too little fresh news to fill the map, older articles are shown as well.
export const fetchSignals = async (): Promise<Signal[]> => {
  const [articles, headlines] = await Promise.all([fetchArticles(), fetchHeadlines()]);
  const analysed = new Set(articles.map(article => article.title));
  const all = [
    ...articles,
    ...headlines.filter(item => !analysed.has(item.title)).map(({ title, link, source, date }) =>
      ({ id: link, title, date, source, sourceUrl: link, telegramAnalysis: '', fullArticle: '' }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  const oldest = new Date(Date.now() - MAP_DAYS * 86400000).toISOString();
  const recent = all.filter(article => article.date > oldest);
  return toSignals(recent.length >= MIN_ON_MAP ? recent : all);
};

// Before 2027 a failed AI call saved a stock paragraph, and section pages such as "Middle East - BBC"
// were saved as stories. Neither is worth reading.
const isRealStory = (article: Article): boolean =>
  !article.telegramAnalysis.includes('signals a significant shift in regional dynamics') &&
  withoutSource(article.title).split(' ').length > 3;

export const fetchArticles = async (): Promise<Article[]> => {
  try {
    const repo = 'chokoboy6266-web/geopolitical-dashboard';
    const url = `https://raw.githubusercontent.com/${repo}/main/api/articles.json`;
    const response = await fetch(url);
    if (!response.ok) {
      const localResponse = await fetch('/api/articles.json').catch(() => null);
      if (localResponse && localResponse.ok) {
        const list = await localResponse.json();
        return list.length > 0 ? list : mockArticles;
      }
      return mockArticles;
    }
    const list = (await response.json()).filter(isRealStory);
    return list.length > 0 ? list : mockArticles;
  } catch (error) {
    console.error("Failed to fetch articles:", error);
    try {
      const localResponse = await fetch('/api/articles.json');
      if (localResponse.ok) {
        const list = await localResponse.json();
        return list.length > 0 ? list : mockArticles;
      }
    } catch {}
    return mockArticles;
  }
};

