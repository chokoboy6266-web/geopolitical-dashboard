import React from "react";
import type { Signal } from "../services/aiService";
import SignalCard from "./SignalCard";

interface SidePanelProps {
  signals: Signal[];
  loading: boolean;
  selectedSignalId: string | null;
  searchTerm: string;
  onSearch: (term: string) => void;
  onShowOnGlobe: (signal: Signal) => void;
  onReadAnalysis: (id: string) => void;
  onClearSelection: () => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

const SidePanel: React.FC<SidePanelProps> = ({
  signals,
  loading,
  selectedSignalId,
  searchTerm,
  onSearch,
  onShowOnGlobe,
  onReadAnalysis,
  onClearSelection,
  selectedCategory,
  onSelectCategory
}) => {
  const categoriesList = [
    { id: 'all', label: 'All', emoji: '🌐', color: '#4dabf7' },
    { id: 'security', label: 'Security', emoji: '🛡️', color: '#f03e3e' },
    { id: 'energy', label: 'Energy', emoji: '⚡', color: '#fab005' },
    { id: 'technology', label: 'Tech', emoji: '💻', color: '#15aabf' },
    { id: 'diplomacy', label: 'Diplomacy', emoji: '🕊️', color: '#40c057' }
  ];

  // Clustering Check
  const regionCounts = signals.reduce((acc, s) => {
    acc[s.region] = (acc[s.region] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const hotspots = Object.entries(regionCounts)
    .filter(([_, count]) => count > 1)
    .map(([region, _]) => region);

  return (
    <div className="side-panel" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', background: 'rgba(255, 255, 255, 0.01)', height: '100%', borderLeft: '1px solid rgba(255,255,255,0.05)' }}>
      <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem' }}>Global Intelligence</h2>

        <input
          type="search"
          aria-label="Search stories"
          placeholder="Search stories, places or sources..."
          value={searchTerm}
          onChange={(e) => onSearch(e.target.value)}
          style={{
            width: '100%',
            padding: '0.6rem 1rem',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.1)',
            backgroundColor: '#151515',
            color: '#fff',
            fontSize: '16px', // Smaller text makes iPhones zoom in when the box is tapped
            marginBottom: '1rem'
          }}
        />

        {/* Category Filters */}
        <div 
          className="category-filters" 
          style={{ 
            display: 'flex', 
            overflowX: 'auto', 
            gap: '0.4rem', 
            marginBottom: '1rem',
            paddingBottom: '0.4rem',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none'
          }}
        >
          {categoriesList.map(cat => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.4rem 0.75rem',
                  borderRadius: '20px',
                  border: isSelected ? `1px solid ${cat.color}` : '1px solid rgba(255,255,255,0.06)',
                  background: isSelected ? `${cat.color}15` : 'rgba(255,255,255,0.02)',
                  color: isSelected ? cat.color : '#888',
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Clustering Alert - Styled as info, not error */}
        {!selectedSignalId && hotspots.length > 0 && (
          <div style={{ background: 'rgba(77, 171, 247, 0.1)', border: '1px solid rgba(77, 171, 247, 0.2)', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4dabf7', fontSize: '0.8rem', fontWeight: '600' }}>
              <span style={{ fontSize: '1rem' }}>ℹ️</span>
              Multiple signals detected in {hotspots.join(", ")}
            </div>
          </div>
        )}

        {selectedSignalId && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '0.5rem 0.75rem', borderRadius: '8px' }}>
            <span style={{ fontSize: '0.8rem', color: '#aaa' }}>Targeted Intel Focus</span>
            <button onClick={onClearSelection} style={{ background: 'transparent', border: 'none', color: '#4dabf7', cursor: 'pointer', fontSize: '0.8rem' }}>Clear</button>
          </div>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: '#666', marginTop: '2rem' }}>Fetching live intelligence feed...</div>
        ) : signals.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#666', marginTop: '2rem' }}>No stories match your search or filter.</div>
        ) : (
          signals.map(signal => (
            <SignalCard
              key={signal.id}
              signal={signal}
              isSelected={signal.id === selectedSignalId}
              onShowOnGlobe={() => onShowOnGlobe(signal)}
              onReadAnalysis={() => onReadAnalysis(signal.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default SidePanel;
