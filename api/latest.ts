// @ts-nocheck
import { fetchNewsItems } from './_lib/news.js';

// Every current world headline from well-known newsrooms, for the library
export default async function handler(req: any, res: any) {
  try {
    const items = await fetchNewsItems();
    // Vercel keeps the answer for 10 minutes, so many visitors still mean only a few Google requests
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    return res.status(200).json({
      headlines: items.filter(item => item.pubDate).map(item => ({
        title: item.title,
        link: item.link,
        source: item.source,
        date: new Date(item.pubDate).toISOString()
      }))
    });
  } catch (error: any) {
    console.error('LATEST ERROR:', error);
    return res.status(503).json({ error: 'News is busy' });
  }
}
