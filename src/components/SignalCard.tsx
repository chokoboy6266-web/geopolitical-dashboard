import React, { useEffect, useRef, useState } from "react";
import { CATEGORIES } from "../categories";
import CountryViews from "./CountryViews";
import { withoutSource } from "../services/aiService";
import type { Signal } from "../services/aiService";

interface SignalCardProps {
  signal: Signal;
  isMobile: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onShowOnGlobe: () => void;
  onReadAnalysis: () => void;
  onResearch: (topic: string) => void;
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
const SignalCard: React.FC<SignalCardProps> = ({ signal, isMobile, isSelected, onSelect, onShowOnGlobe, onReadAnalysis, onResearch }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [showViews, setShowViews] = useState(false);

  const { coverage, agree, differ, risk, riskReason, topic } = signal.article;
  const { color: categoryColor, label } = CATEGORIES[signal.category];
  const headline = withoutSource(signal.summary);

  useEffect(() => {
    if (isSelected) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [isSelected]);

  const shareText = `${headline}\n\n${signal.sourceUrl}\n\n#Geopolitics`;

  return (
    <div ref={cardRef} className={`story${isSelected ? ' open' : ''}`} style={{ borderLeftColor: isSelected ? categoryColor : 'transparent' }}>
      <button className="story-head" onClick={onSelect} aria-expanded={isSelected}>
        <span className="story-meta">
          <span style={{ color: categoryColor }}>● {label}</span> · {signal.source} · {timeAgo(signal.date)}{coverage && ` · ${coverage.length} countries`}
        </span>
        <span className="story-title">{headline}</span>
      </button>

      {isSelected && (
        <div style={{ padding: '0 1.25rem 1.25rem', animation: 'slideDown 0.25s ease' }}>
          <p style={{ color: 'var(--text-soft)', fontSize: '0.9rem', lineHeight: '1.55', marginBottom: '1rem' }}>
            {signal.takeaway}
          </p>

          {risk && (
            <div className="risk">
              <div className="risk-label"><strong>Risk {risk}/10</strong> AI estimate</div>
              <div className="risk-bar"><div style={{ width: `${risk * 10}%` }} /></div>
              {riskReason && <p>{riskReason}</p>}
            </div>
          )}

          {coverage && (
            <button className="compare-button" onClick={() => setShowViews(!showViews)} aria-expanded={showViews}>
              {showViews ? 'Hide country views' : `See how ${coverage.length} countries report it`}
            </button>
          )}
          {showViews && coverage && <CountryViews coverage={coverage} agree={agree} differ={differ} />}

          <button
            onClick={onReadAnalysis}
            style={{ width: '100%', background: 'var(--accent)', color: 'var(--ground)', border: 'none', padding: '0.7rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: '700', fontFamily: 'inherit', cursor: 'pointer', marginBottom: '0.5rem' }}
          >
            Read full analysis
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 1.1rem' }}>
            {isMobile && signal.coordinates && <button onClick={onShowOnGlobe} style={linkStyle}>Show on map</button>}
            {topic && <button onClick={() => onResearch(topic)} style={linkStyle}>Research this</button>}
            <a href={signal.sourceUrl} target="_blank" rel="noopener noreferrer" style={linkStyle}>Source ↗</a>
            <a href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" style={linkStyle}>Share on X ↗</a>
          </div>

        </div>
      )}
    </div>
  );
};

export default SignalCard;
