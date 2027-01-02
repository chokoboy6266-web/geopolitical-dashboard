// @ts-nocheck
import { isAuthorized } from './_lib/auth.js';
import { ACCURACY, unsupportedClaims } from './_lib/voice.js';
import { COUNTRIES } from '../src/countries.js';
import { addMissingOutlets, compareCoverage, isRepeat } from './_lib/coverage.js';
import { fetchNewsItems } from './_lib/news.js';
import { getJsonFile, updateJsonFile } from './_lib/github-store.js';

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GROQ_API_KEY = process.env.GROK_API_KEY; // Groq (fast inference), not xAI's Grok
const CHANNEL_ID = '@IndiaWorldIntel';
const ARTICLES_FILE = 'api/articles.json';

const CATEGORIES = ['security', 'energy', 'technology', 'diplomacy'];

async function askGroq(prompt: string, mayWait = true) {
  if (!GROQ_API_KEY) throw new Error('Groq key is not set');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_API_KEY}` },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' }
    })
  });
  const data = await res.json();
  // The free plan allows only so many words a minute
  const wait = Number(res.headers.get('retry-after'));
  if (res.status === 429 && mayWait && wait > 0 && wait <= 15) {
    await new Promise(resolve => setTimeout(resolve, wait * 1000));
    return askGroq(prompt, false);
  }
  if (!res.ok) throw new Error(`Groq answered ${res.status}: ${data.error?.message}`);
  return JSON.parse(data.choices[0].message.content);
}

// Local crimes, accidents and human-interest stories can be reported everywhere without being geopolitics
async function keepWorldAffairs(ranked: any[]) {
  const { worldAffairs } = await askGroq(`
    Which of these headlines are about relations between countries, war or armed conflict, foreign policy, sanctions, trade, energy supply, or a political change that matters beyond one country?
    Leave out local crimes, accidents, disasters, weather, sport, culture and human-interest stories, even when they are widely reported.
${ranked.map((r, i) => `    ${i}. ${r.story.title}`).join('\n')}

    Respond ONLY with a JSON object: { "worldAffairs": [numbers of the headlines that qualify] }
  `.trim());
  return ranked.filter((_, i) => worldAffairs.map(Number).includes(i));
}

// One headline per country about exactly this event. The writer sees only these, so a story that
// merely shares a few words can't leak into the article. Null if we already wrote about the event.
async function chooseCoverage(title: string, matches: any[], recent: any[]) {
  const { sameEvent = [], alreadyCovered } = await askGroq(`
    The story: ${title}

    1. First say in one sentence what this story's main news is. Use only its own words. For example, "Russia gained little ground in 2026" and "Russia and Ukraine swap prisoners" are different events, although both are about the same war.
    2. Which of these headlines report that same main news? Leave out headlines about a related but different event, even when they name the same people or countries. None is a good answer. Choose at most one per country, the closest one.
${matches.map((m, i) => `    ${i}. [${m.outlet.country}] ${m.title}`).join('\n')}

    3. Is its main news the same event as one of these articles we already published? A real new development is not the same event, but another report or a later update of the same prisoner swap, truce, visit or attack is.
${recent.map(a => `    - ${a.title}. ${a.keyTakeaway || ''}`).join('\n')}

    Respond ONLY with a JSON object: { "mainNews": "...", "sameEvent": [numbers of the chosen headlines], "alreadyCovered": true or false }
  `.trim());
  if (alreadyCovered === true) return null;
  // The links come from our own list, so the AI can't make up a source
  const coverage: any[] = [];
  for (const match of sameEvent.map((i: any) => matches[i]).filter(Boolean)) {
    const { country, name, ownership } = match.outlet;
    if (coverage.some(c => c.country === country)) continue;
    coverage.push({ country, outlet: name, ownership, title: match.title, link: match.link });
  }
  return coverage;
}

// Null if every draft says something the headlines don't: no article beats a wrong one
async function writeArticle(title: string, coverage: any[], rejected: string[] = [], attemptsLeft = 3) {
  const prompt = `
    You write short, plain news briefs for readers all over the world. You have ONLY these headlines, not the articles behind them:
    Main story: ${title}
${coverage.map((c, i) => `    ${i}. [${c.country}, ${c.outlet}] ${c.title}`).join('\n')}

    ${ACCURACY}
    - Use only what these headlines say. Name no other country, number, quote, treaty, reason or background, not even to speculate. A short brief is better than a guess.
    - Say who made each claim. A claim by a governor is the governor's, not "Moscow's". Write names exactly as the headlines do, without adding a first name or job title. Never say how a government sees or justifies something unless a headline says it.
    - Describe each headline's wording, never the outlet's motives, and never group outlets as "Western" or "Gulf".
    ${rejected.length ? `- Your last draft was rejected. Fix these: ${rejected.join('; ')}` : ''}

    Respond ONLY with a JSON object:
    {
      "telegramAnalysis": "The story in plain words, max 60 words.",
      "fullArticle": "100 to 150 words in exactly two parts with these markdown titles: # What happened, # What is not clear yet. The second part says what these headlines leave open.",
      "keyTakeaway": "One sentence: what this story shows, using only the headlines.",
      "country": "Exactly one country: where it belongs on a map, by common English name, e.g. United States. An attack or event: the country where it happens. A statement: the country of the person or government speaking.",
      "connections": ["Up to 4 other countries the headlines name as involved. Not the outlets' own countries."],
      "category": "One of: ${CATEGORIES.join(', ')}",
      "risk": "Whole number 1-10 for how likely this is to lead to armed conflict or serious disruption. 1 = routine, 5 = tense, 10 = major war under way. Domestic matters are 1 or 2.",
      "riskReason": "One short sentence explaining the number, without digits.",
      "topic": "2 to 4 plain words to search for this incident",
      "framings": ["For each numbered headline, in the same order: max 15 words on what it puts first"],
      "agree": "One sentence that is true for every single numbered headline. If one of them does not mention a number or detail, leave it out.",
      "differ": "One or two sentences: the clearest difference in what they put first, naming countries. Before saying that only some headlines mention something, check that the others do not."
    }
  `.trim();

  const ai = await askGroq(prompt);
  if (!ai.telegramAnalysis || !ai.fullArticle) throw new Error('Groq left out the analysis');

  const { risk: _, framings = [], ...text } = ai;
  const problems = [
    ...unsupportedClaims(Object.values(text).flat().join('\n'), [title, ...coverage.flatMap(c => [c.title, c.outlet])], coverage.map(c => c.country)),
    ...coverage.flatMap((c, i) => unsupportedClaims(framings[i] || '', [c.title, c.outlet], [c.country]))
  ].map(claim => `"${claim}" is not in the headlines`);
  if (!COUNTRIES[ai.country]) problems.push('"country" must be exactly one country name');
  for (const number of (coverage.length > 1 && ai.agree?.match(/\d+/g)) || []) {
    if (!coverage.every(c => c.title.includes(number))) problems.push(`"agree" says ${number}, but not every headline does`);
  }
  if (problems.length) {
    console.warn('Draft rejected:', title, problems);
    return attemptsLeft > 1 ? writeArticle(title, coverage, problems, attemptsLeft - 1) : null;
  }

  const risk = Math.round(Number(ai.risk));
  return {
    telegramAnalysis: ai.telegramAnalysis.trim(),
    fullArticle: ai.fullArticle.trim(),
    keyTakeaway: ai.keyTakeaway,
    country: ai.country,
    connections: (ai.connections || []).filter((c: string) => c !== ai.country && COUNTRIES[c]).slice(0, 4),
    category: CATEGORIES.includes(ai.category) ? ai.category : 'security',
    risk: risk >= 1 && risk <= 10 ? risk : undefined,
    riskReason: ai.riskReason,
    topic: ai.topic,
    // One country on its own is not a comparison
    ...(coverage.length > 1 && framings.length >= coverage.length && {
      coverage: coverage.map((c, i) => ({ ...c, framing: framings[i] })), agree: ai.agree, differ: ai.differ
    })
  };
}

function escapeHTML(str: string) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[m] || m));
}

export default async function handler(req: any, res: any) {
  if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const newsItems = await fetchNewsItems();
    if (newsItems.length === 0) return res.status(200).json({ status: 'no valid news' });

    // Persistent Deduplication - skip anything already posted in recent history, not just the last one
    const currentArticles = await getJsonFile(ARTICLES_FILE);
    const postedTitles = new Set(currentArticles.map((a: any) => a.title));
    const recentTitles = currentArticles.slice(0, 12).map((a: any) => a.title);
    const unposted = newsItems.filter(item => !postedTitles.has(item.title) && !isRepeat(item.title, recentTitles));

    // The story reported in the most countries is both the biggest and the best one to compare
    const ranked = (await compareCoverage(unposted)).sort((a, b) => b.countries - a.countries);
    // The best story is new and covered by at least two outlets, otherwise there is nothing to compare
    const recent = currentArticles.slice(0, 8);
    const options: any[] = [];
    for (const candidate of (await keepWorldAffairs(ranked.slice(0, 15))).slice(0, 4)) {
      const coverage = await chooseCoverage(candidate.story.title, await addMissingOutlets(candidate), recent);
      if (coverage) options.push({ story: candidate.story, coverage });
      if (coverage?.length > 1) break;
    }
    const selected = options.sort((a, b) => b.coverage.length - a.coverage.length)[0];
    if (!selected) return res.status(200).json({ status: 'skipped', reason: 'No new world affairs story' });

    const selectedNews = selected.story;
    const analysis = await writeArticle(selectedNews.title, selected.coverage);
    if (!analysis) return res.status(200).json({ status: 'skipped', reason: 'Every draft said something the headlines do not' });

    // Unique ID for the article
    const articleId = 'art_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 7);

    // Save article to GitHub database
    const newArticle = {
      id: articleId,
      title: selectedNews.title,
      date: new Date().toISOString(),
      source: selectedNews.source,
      sourceUrl: selectedNews.link,
      ...analysis
    };
    currentArticles.unshift(newArticle);
    if (currentArticles.length > 50) {
      currentArticles.pop();
    }
    await updateJsonFile(ARTICLES_FILE, currentArticles, 'Update intelligence articles database [skip ci]');
    
    // Safely format for HTML mode
    const title = escapeHTML(selectedNews.title);
    const situation = escapeHTML(analysis.telegramAnalysis);
    const source = escapeHTML(selectedNews.source);
    const link = selectedNews.link;
    const webArticleLink = `https://geopolitical-dashboard-steel.vercel.app/?article=${articleId}`;

    const intelMessage = `
<b>📢 STRATEGIC BULLETIN</b>
--------------------------------
<b>🚀 DEVELOPMENT:</b> 
${title.toUpperCase()}

<b>📍 THE SITUATION:</b> 
High-signal development detected. Strategic assessment follows.

<b>🧠 EXPERT ANALYSIS (Shivam Punjabi Style):</b>
${situation}

<b>🔗 Source:</b> ${source}
<b>🌐 Web Dashboard:</b> <a href="${webArticleLink}">Read Full Deep-Dive Analysis</a>

--------------------------------
📡 <b>Official Feed:</b> @IndiaWorldIntel (v2.0 AI-Driven)
    `.trim();

    // Viral Sharing Buttons
    const shareText = encodeURIComponent(`🚨 Intelligence Alert: ${selectedNews.title}\n\nJoin the live feed: https://t.me/IndiaWorldIntel`);
    
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: CHANNEL_ID,
        text: intelMessage,
        parse_mode: 'HTML',
        disable_web_page_preview: false,
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🚀 Share on X', url: `https://twitter.com/intent/tweet?text=${shareText}` },
              { text: '📱 WhatsApp', url: `https://wa.me/?text=${shareText}` }
            ],
            [
              { text: '📖 Read Full Deep-Dive', url: webArticleLink },
              { text: '🌐 Source Report', url: link }
            ]
          ]
        }
      }),
    });

    return res.status(200).json({ status: 'success', news: selectedNews.title, articleId });

  } catch (error: any) {
    console.error('POLL ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}

