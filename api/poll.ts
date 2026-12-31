// @ts-nocheck
import { isAuthorized } from './_lib/auth.js';
import { ACCURACY, VOICE, unsupportedAccusations } from './_lib/voice.js';
import { addMissingOutlets, compareCoverage, isRepeat } from './_lib/coverage.js';
import { fetchNewsItems } from './_lib/news.js';
import { getJsonFile, updateJsonFile } from './_lib/github-store.js';

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GROQ_API_KEY = process.env.GROK_API_KEY; // Groq (fast inference), not xAI's Grok
const CHANNEL_ID = '@IndiaWorldIntel';
const ARTICLES_FILE = 'api/articles.json';

const CATEGORIES = ['security', 'energy', 'technology', 'diplomacy'];

async function askGroq(prompt: string) {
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

// Throws if the AI fails: the next run tries again, which beats publishing filler text
async function getAnalysis(title: string, matches: any[], attemptsLeft = 3) {
  const prompt = `
    ${VOICE}
    Focus on: Power Shifts, Economic Realism (Energy/Trade), and Hidden Interests.
    Style: Deep, insightful, narrative-driven, yet accessible. Avoid mainstream rhetoric.
    News Title: ${title}

    ${ACCURACY}

    Then compare how other countries' media reported the same incident, using ONLY these headlines:
${matches.map((m, i) => `    ${i}. [${m.outlet.country}, ${m.outlet.name}] ${m.title}`).join('\n')}

    Rules for the comparison:
    - Many headlines are about something else. Ignore those. Include every country that has a headline on this incident, one headline each, the closest one.
    - You have only seen headlines, not articles. Describe wording and emphasis, never motives, causes or links between events that the headline itself does not state.

    Respond ONLY with a JSON object:
    {
      "telegramAnalysis": "A concise, hard-hitting analysis (max 120 words) suitable for a Telegram post.",
      "fullArticle": "A detailed, long-form analytical article (300-450 words) with markdown titles: # Executive Summary, # Strategic Implications, # Economic & Resource Reality, # The Path Ahead.",
      "keyTakeaway": "One sentence: the most important consequence for the wider world.",
      "country": "The country where the incident is happening, by its common English name, e.g. United States, Ukraine. For a call, summit or statement, use the country it is mainly about. Empty only if no country fits.",
      "connections": ["Up to 4 other countries directly involved, by common English name"],
      "category": "One of: ${CATEGORIES.join(', ')}",
      "risk": "Whole number 1-10 for how likely this is to lead to armed conflict or serious disruption. 1 = routine, 5 = tense, 10 = major war under way. Domestic matters are 1 or 2.",
      "riskReason": "One short sentence explaining the number.",
      "topic": "2 to 4 plain words to search for this incident",
      "coverage": [{ "headline": 0, "framing": "Max 15 words on how this headline presents the incident" }],
      "agree": "One sentence: what the chosen headlines agree on.",
      "differ": "One or two sentences: the clearest difference in how they frame it, naming countries."
    }
  `.trim();

  const ai = await askGroq(prompt);
  if (!ai.telegramAnalysis || !ai.fullArticle) throw new Error('Groq left out the analysis');

  // The links come from our own list, so the AI can't make up a source
  const coverage = [];
  for (const { headline, framing } of ai.coverage || []) {
    const match = matches[headline];
    if (!match || !framing || coverage.some(c => c.country === match.outlet.country)) continue;
    const { country, name, ownership } = match.outlet;
    coverage.push({ country, outlet: name, ownership, title: match.title, link: match.link, framing });
  }
  const risk = Math.round(Number(ai.risk));

  const unsupported = [
    ...unsupportedAccusations(JSON.stringify(ai), [title, ...coverage.map(c => c.title)]),
    ...coverage.flatMap(c => unsupportedAccusations(c.framing, [c.title]))
  ];
  if (unsupported.length) {
    if (attemptsLeft > 1) return getAnalysis(title, matches, attemptsLeft - 1);
    throw new Error(`AI kept adding accusations no headline makes: ${unsupported.join(', ')}`);
  }

  return {
    telegramAnalysis: ai.telegramAnalysis.trim(),
    fullArticle: ai.fullArticle.trim(),
    keyTakeaway: ai.keyTakeaway,
    country: ai.country,
    connections: (ai.connections || []).slice(0, 4),
    category: CATEGORIES.includes(ai.category) ? ai.category : 'security',
    risk: risk >= 1 && risk <= 10 ? risk : undefined,
    riskReason: ai.riskReason,
    topic: ai.topic,
    // One country on its own is not a comparison
    ...(coverage.length > 1 && { coverage, agree: ai.agree, differ: ai.differ })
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
    const selected = (await keepWorldAffairs(ranked.slice(0, 15)))[0];

    if (!selected) {
      return res.status(200).json({ status: 'skipped', reason: 'No new world affairs story' });
    }

    const selectedNews = selected.story;
    const analysis = await getAnalysis(selectedNews.title, await addMissingOutlets(selected));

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

