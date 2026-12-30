import type { ThreatCategory } from './services/aiService';

// `icon` is an SVG path on a 24x24 grid: shield, bolt, chip and speech bubble
export const CATEGORIES: Record<ThreatCategory, { label: string; color: string; icon: string }> = {
  security: { label: 'Security', color: '#FF6B7A', icon: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z' },
  energy: { label: 'Energy', color: '#F2C94C', icon: 'M13.5 2 4.5 13.5H11L9.5 22l9.5-12h-6.5z' },
  technology: { label: 'Tech', color: '#4CC3FF', icon: 'M8 2h2v3h4V2h2v3h3v3h3v2h-3v4h3v2h-3v3h-3v3h-2v-3h-4v3H8v-3H5v-3H2v-2h3v-4H2V8h3V5h3z' },
  diplomacy: { label: 'Diplomacy', color: '#5FD9A5', icon: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 5v-5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z' }
};
