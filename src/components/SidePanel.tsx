import React from "react";
import type { Signal } from "../services/aiService";
import SignalCard from "./SignalCard";

interface SidePanelProps {
  isMobile: boolean;
  signals: Signal[];
  loading: boolean;
  selectedSignalId: string | null;
  searchTerm: string;
  onSearch: (term: string) => void;
  onSelect: (signal: Signal) => void;
  onShowOnGlobe: (signal: Signal) => void;
  onReadAnalysis: (id: string) => void;
  onResearch: (topic: string) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

const SidePanel: React.FC<SidePanelProps> = ({
  isMobile,
  signals,
  loading,
  selectedSignalId,
  searchTerm,
  onSearch,
  onSelect,
  onShowOnGlobe,
  onReadAnalysis,
  onResearch,
  selectedCategory,
  onSelectCategory
}) => {
  const categoriesList = [
    { id: 'all', label: 'All', color: '#FF8A3D' },
    { id: 'security', label: 'Security', color: '#FF6B7A' },
    { id: 'energy', label: 'Energy', color: '#F2C94C' },
    { id: 'technology', label: 'Tech', color: '#4CC3FF' },
    { id: 'diplomacy', label: 'Diplomacy', color: '#5FD9A5' }
  ];

  return (
    <div className="side-panel" style={{ width: '100%', display: 'flex', flexDirection: 'column', background: 'var(--surface)', height: '100%', borderLeft: '1px solid rgba(255,255,255,0.05)' }}>
      <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <input
          type="search"
          aria-label="Search stories"
          placeholder="Search stories"
          value={searchTerm}
          onChange={(e) => onSearch(e.target.value)}
          style={{
            width: '100%',
            padding: '0.6rem 1rem',
            borderRadius: '8px',
            border: '1px solid var(--line)',
            backgroundColor: 'var(--field)',
            color: 'var(--text)',
            fontSize: '16px', // Smaller text makes iPhones zoom in when the box is tapped
            marginBottom: '0.75rem'
          }}
        />

        {/* Category Filters */}
        <div 
          className="category-filters" 
          style={{ 
            display: 'flex', 
            overflowX: 'auto', 
            gap: '0.3rem', 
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
                  padding: '0.4rem 0.6rem',
                  borderRadius: '20px',
                  border: isSelected ? `1px solid ${cat.color}` : '1px solid rgba(255,255,255,0.06)',
                  background: isSelected ? `${cat.color}15` : 'rgba(255,255,255,0.02)',
                  color: isSelected ? cat.color : 'var(--text-soft)',
                  fontSize: '0.75rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--text-quiet)', marginTop: '2rem' }}>Loading stories...</div>
        ) : signals.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-quiet)', marginTop: '2rem' }}>No stories match your search or filter.</div>
        ) : (
          signals.map(signal => (
            <SignalCard
              key={signal.id}
              signal={signal}
              isMobile={isMobile}
              isSelected={signal.id === selectedSignalId}
              onSelect={() => onSelect(signal)}
              onShowOnGlobe={() => onShowOnGlobe(signal)}
              onReadAnalysis={() => onReadAnalysis(signal.id)}
              onResearch={onResearch}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default SidePanel;
