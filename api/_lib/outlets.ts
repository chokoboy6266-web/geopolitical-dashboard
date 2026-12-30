// One English-language outlet per country. `ownership` is shown to readers, so they know when a
// government is behind the outlet.
export interface Outlet {
  country: string;
  name: string;
  site: string;
  ownership?: string;
}

export const OUTLETS: Outlet[] = [
  { country: 'India', name: 'Press Trust of India', site: 'ptinews.com' },
  { country: 'Pakistan', name: 'Dawn', site: 'dawn.com' },
  { country: 'China', name: 'Global Times', site: 'globaltimes.cn', ownership: 'State-run' },
  { country: 'Iran', name: 'Tehran Times', site: 'tehrantimes.com', ownership: 'State-linked' },
  { country: 'Japan', name: 'The Japan Times', site: 'japantimes.co.jp' },
  { country: 'United States', name: 'AP News', site: 'apnews.com' },
  { country: 'United Kingdom', name: 'BBC', site: 'bbc.com', ownership: 'Publicly funded' },
  { country: 'Qatar', name: 'Al Jazeera', site: 'aljazeera.com', ownership: 'State-funded' },
  { country: 'Israel', name: 'The Times of Israel', site: 'timesofisrael.com' },
  { country: 'Germany', name: 'DW', site: 'dw.com', ownership: 'Publicly funded' },
  { country: 'Russia', name: 'TASS', site: 'tass.com', ownership: 'State-run' },
  { country: 'Turkey', name: 'TRT World', site: 'trtworld.com', ownership: 'State-run' },
  { country: 'France', name: 'France 24', site: 'france24.com', ownership: 'Publicly funded' },
  { country: 'Saudi Arabia', name: 'Arab News', site: 'arabnews.com' },
  { country: 'Ukraine', name: 'The Kyiv Independent', site: 'kyivindependent.com' }
];
