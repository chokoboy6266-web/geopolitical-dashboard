// @ts-nocheck
import { OUTLETS } from './outlets.js';
import { searchNews } from './news.js';

const COMMON_WORDS = new Set(('about after again against amid says said over with from that this than their have been will into more what when where which while would could first year years news live update updates world report reports people were they your here just also make makes know during before being under still back must how why who has had its are was for the and not but new out all can may off top one two day days end').split(' '));

const withoutSource = (title: string) => title.replace(/ - [^-]+$/, '');

// Headline -> its meaningful words, with common endings cut so "Russian" and "Russia" can meet
const wordsOf = (title: string) => new Set(
  (withoutSource(title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').match(/[a-z]{3,}/g) || [])
    .filter(word => !COMMON_WORDS.has(word))
    .map(word => word.length > 4 ? word.replace(/(ian|es|ed|ing|s|n)$/, '') : word)
);

const MIN_SCORE = 7; // Roughly two shared words, at least one of them unusual
const STRONG_SCORE = 10;
const HEADLINES_PER_OUTLET = 3;

// Finds how each country's outlet covered each story. Shared rare words ("Finland") count for more
// than shared common ones ("Trump"). This only shortlists: the AI then drops the false matches.
export async function compareCoverage(stories: { title: string }[]) {
  const feeds = await Promise.allSettled(OUTLETS.map(outlet => searchNews(`site:${outlet.site} when:2d`)));
  const headlines = feeds.flatMap((feed, i) =>
    feed.status === 'fulfilled' ? feed.value.map(item => ({ ...item, outlet: OUTLETS[i], words: wordsOf(item.title) })) : []
  );

  const timesUsed = new Map();
  for (const { words } of headlines) for (const word of words) timesUsed.set(word, (timesUsed.get(word) || 0) + 1);
  const score = (a: Set<string>, b: Set<string>) => {
    const shared = [...a].filter(word => b.has(word) && timesUsed.has(word));
    return shared.length < 2 ? 0 : shared.reduce((sum, word) => sum + Math.log(headlines.length / timesUsed.get(word)), 0);
  };

  return stories.map(story => {
    const words = wordsOf(story.title);
    const matches = headlines
      .map(({ title, link, outlet, words: other }) => ({ title: withoutSource(title), link, outlet, score: score(words, other) }))
      .filter(match => match.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score);
    return {
      story,
      countries: new Set(matches.filter(m => m.score >= STRONG_SCORE).map(m => m.outlet.country)).size,
      matches: OUTLETS.flatMap(outlet => matches.filter(m => m.outlet === outlet).slice(0, HEADLINES_PER_OUTLET))
    };
  });
}

// True when most of a headline's words were already in a recent one, i.e. the same incident again
export const isRepeat = (title: string, recentTitles: string[]) => {
  const words = [...wordsOf(title)];
  return recentTitles.some(recent => {
    const seen = wordsOf(recent);
    return words.filter(word => seen.has(word)).length >= words.length / 2;
  });
};
