// @ts-nocheck
import { OUTLETS } from './_lib/outlets.js';
import { searchNews } from './_lib/news.js';

// A few sites per search: with more, Google lets the biggest ones crowd out the rest. India's
// agency comes first in the list and gets a search of its own, as it was the one crowded out most.
const GROUPS = [OUTLETS.slice(0, 1), OUTLETS.slice(1, 6), OUTLETS.slice(6, 11), OUTLETS.slice(11)];

// Google also returns pages that only mention the topic somewhere in the text or in a sidebar, so a
// headline must contain at least half of the topic's words itself. "strikes" also finds "strike".
function isAbout(topic: string) {
  const clean = (text: string) => text.toLowerCase().replace(/[.’']/g, '');
  const words = clean(topic).split(/[^\p{L}\p{N}]+/u).filter(word => word && !['the', 'of', 'and', 'in', 'on', 'to', 'a', 'vs'].includes(word));
  const patterns = words.map(word => new RegExp(`(?<!\\p{L})${word.length > 3 ? word.replace(/s$/, '') : `${word}(?!\\p{L})`}`, 'u'));
  return (title: string) => patterns.filter(pattern => pattern.test(clean(title))).length >= patterns.length / 2;
}

export default async function handler(req: any, res: any) {
  // Quotes, brackets and colons are search operators, which would break the site filter
  const topic = String(req.query.q || '').replace(/["():]/g, ' ').trim().slice(0, 80);
  if (topic.length < 2) return res.status(400).json({ error: 'Enter a topic' });

  const searches = await Promise.allSettled(GROUPS.map(group =>
    searchNews(`${topic} (${group.map(outlet => `site:${outlet.site}`).join(' OR ')}) when:1y`)
  ));
  if (searches.every(search => search.status === 'rejected')) {
    return res.status(503).json({ error: 'Google News is busy' });
  }

  const matchesTopic = isAbout(topic);
  const headlines = searches.flatMap(search => search.status === 'fulfilled' ? search.value : []).flatMap(item => {
    const outlet = OUTLETS.find(o => item.site.endsWith(`//${o.site}`) || item.site.endsWith(`.${o.site}`));
    return outlet && item.pubDate && matchesTopic(item.title.replace(/ - [^-]+$/, '')) ? [{
      title: item.title.replace(/ - [^-]+$/, ''),
      link: item.link,
      date: new Date(item.pubDate).toISOString(),
      country: outlet.country,
      outlet: outlet.name,
      ownership: outlet.ownership
    }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date));

  // Vercel keeps complete answers for an hour, so popular topics don't use up Google's request limit
  if (searches.every(search => search.status === 'fulfilled')) {
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  }
  return res.status(200).json({ headlines });
}
