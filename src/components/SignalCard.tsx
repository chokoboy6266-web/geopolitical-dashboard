import React, { useEffect, useRef, useState } from "react";
import { withoutSource } from "../services/aiService";
import type { Signal } from "../services/aiService";

const CATEGORY_COLORS: Record<string, string> = {
  security: '#FF6B7A',
  energy: '#F2C94C',
  technology: '#4CC3FF',
  diplomacy: '#5FD9A5'
};

const CATEGORY_LABELS: Record<string, string> = {
  security: 'Security',
  energy: 'Energy',
  technology: 'Tech',
  diplomacy: 'Diplomacy'
};

interface SignalCardProps {
  signal: Signal;
  isMobile: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onShowOnGlobe: () => void;
  onReadAnalysis: () => void;
}

const timeAgo = (date: string): string => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const linkStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  padding: '0.4rem 0',
  color: 'var(--text-soft)',
  fontSize: '0.8rem',
  fontFamily: 'inherit',
  textDecoration: 'none',
  cursor: 'pointer'
};

// A closed card is just the headline. Opening it (by click, or from its dot on the globe) shows the rest.
const SignalCard: React.FC<SignalCardProps> = ({ signal, isMobile, isSelected, onSelect, onShowOnGlobe, onReadAnalysis }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [showAngles, setShowAngles] = useState(false);

  const analysis = signal.analysis;
  const categoryColor = CATEGORY_COLORS[signal.category];
  const headline = withoutSource(signal.summary);

  useEffect(() => {
    if (isSelected) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [isSelected]);

  const insight = analysis ? `\n\n💡 ${analysis.keyTakeaway.split('.')[0]}.` : '';
  const shareText = `${headline}${insight}\n\n${signal.sourceUrl}\n\n#Geopolitics`;

  const angles = analysis && [
    ['Strategic', analysis.perspectives.strategic],
    ['Economic', analysis.perspectives.economic],
    ['Risk', analysis.perspectives.risk],
    ['Impact', analysis.secondOrderImpact.strategic]
  ];

  return (
    <div ref={cardRef} className={`story${isSelected ? ' open' : ''}`} style={{ borderLeftColor: isSelected ? categoryColor : 'transparent' }}>
      <button className="story-head" onClick={onSelect} aria-expanded={isSelected}>
        <span className="story-meta">
          <span style={{ color: categoryColor }}>● {CATEGORY_LABELS[signal.category]}</span> · {signal.source} · {timeAgo(signal.date)}
        </span>
        <span className="story-title">{headline}</span>
      </button>

      {isSelected && (
        <div style={{ padding: '0 1.25rem 1.25rem', animation: 'slideDown 0.25s ease' }}>
          <p style={{ color: 'var(--text-soft)', fontSize: '0.9rem', lineHeight: '1.55', marginBottom: '1rem' }}>
            {analysis?.keyTakeaway || signal.whyItMatters}
          </p>

          <button
            onClick={onReadAnalysis}
            style={{ width: '100%', background: 'var(--accent)', color: 'var(--ground)', border: 'none', padding: '0.7rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: '700', fontFamily: 'inherit', cursor: 'pointer', marginBottom: '0.5rem' }}
          >
            Read full analysis
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 1.1rem' }}>
            {isMobile && <button onClick={onShowOnGlobe} style={linkStyle}>Show on map</button>}
            {analysis && (
              <button onClick={() => setShowAngles(!showAngles)} aria-expanded={showAngles} style={linkStyle}>
                {showAngles ? 'Fewer angles' : 'More angles'}
              </button>
            )}
            <a href={signal.sourceUrl} target="_blank" rel="noopener noreferrer" style={linkStyle}>Source ↗</a>
            <a href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" style={linkStyle}>Share on X ↗</a>
          </div>

          {showAngles && angles && (
            <dl style={{ marginTop: '0.75rem', fontSize: '0.85rem', lineHeight: '1.5' }}>
              {angles.map(([label, text]) => (
                <div key={label} style={{ marginBottom: '0.75rem' }}>
                  <dt style={{ color: 'var(--accent)', fontWeight: '600' }}>{label}</dt>
                  <dd style={{ color: 'var(--text-soft)' }}>{text}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
};

export default SignalCard;
