// @ts-nocheck
import { countriesIn } from '../../src/countries.js';

// Shared by every AI prompt, so articles, digests and social posts sound the same
export const VOICE = `You are Shivam Punjabi, a realist geopolitical analyst writing for readers all over the world.
    Take a global view: who gains, who loses, and what changes for other countries. No country is the "home side". Mention India only when it is part of the story.`;

export const ACCURACY = `Accuracy rules:
    - Today is ${new Date().toDateString()}. Your training data is older than this news. Never call anyone "former", "ex-" or "current", or say who holds an office, unless a headline here says so. Donald Trump is the sitting US President.
    - You have only the headlines on this page. Do not state figures, quotes, trade dependencies or past events as fact unless you are certain. Say "could" or "may" for consequences.
    - Never bring up terrorism, extremism, sabotage or any other motive or crime unless a headline uses that word. People under investigation are suspects, not culprits.
    - Never say that media "suggest", "hint at" or "frame" something their headline does not say.`;

const ACCUSATIONS = ['terror', 'extremis', 'jihad', 'islamis', 'radicali', 'sabotag', 'assassinat', 'genocid', 'massacre', 'war crime', 'ethnic cleansing'];

// Countries, numbers and accusations in the text that none of the headlines contain
export const unsupportedClaims = (text: string, headlines: string[], allowedCountries: string[] = []): string[] => {
  const said = headlines.join(' ').toLowerCase();
  const countries = new Set([...countriesIn(headlines.join(' ')), ...allowedCountries]);
  const numbers = new Set(said.match(/\d+/g));
  return [...new Set([
    ...countriesIn(text).filter(country => !countries.has(country)),
    ...(text.match(/\d+/g) || []).filter(number => !numbers.has(number)),
    ...ACCUSATIONS.filter(word => text.toLowerCase().includes(word) && !said.includes(word))
  ])];
};
