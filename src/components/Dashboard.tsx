import React, { useEffect, useState, useRef } from 'react';
import { fetchArticles, fetchBatchAnalysis, toSignals } from '../services/aiService';
import type { Signal } from '../services/aiService';
import SidePanel from './SidePanel';
import Globe from 'react-globe.gl';
import ArticlesView from './ArticlesView';

const CATEGORY_COLORS: Record<string, string> = {
  security: '#FF6B7A',
  energy: '#F2C94C',
  technology: '#4CC3FF',
  diplomacy: '#5FD9A5'
};

const Dashboard: React.FC = () => {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const globeRef = useRef<any>(null);

  const [isMobile, setIsMobile] = useState<boolean>(window.innerWidth < 768);
  const [activeTab, setActiveTab] = useState<'globe' | 'news' | 'articles'>('globe');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  // Imperative (non-React-state) tooltip: hover must never trigger a Dashboard re-render, because
  // that would rebuild every marker DOM node (react-globe.gl treats a new pointsData/htmlElement
  // identity as "all markers changed"), which re-fires mouseenter on the node under the cursor and
  // loops forever.
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile && activeTab === 'news') setActiveTab('globe'); // Reset tab on desktop
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeTab]);

  useEffect(() => {
    // Follow the URL on load and when the visitor uses the browser's back/forward buttons
    const readUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const articleParam = params.get('article');
      setSelectedArticleId(articleParam);
      setActiveTab(articleParam || params.get('tab') === 'articles' ? 'articles' : 'globe');
    };
    readUrl();
    window.addEventListener('popstate', readUrl);
    return () => window.removeEventListener('popstate', readUrl);
  }, []);

  const loadData = async () => {
    setLoading(true);
    const articles = await fetchArticles();
    setSignals(toSignals(articles));
    setLoading(false);

    // The AI analysis can take 20 seconds, so stories are shown first and it is filled in when ready.
    const analysisMap = await fetchBatchAnalysis(articles);
    if (analysisMap.size > 0) {
      setSignals(current => current.map(s => ({ ...s, analysis: analysisMap.get(s.id) })));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    // Center the globe on the news itself once it loads, instead of the default Atlantic-facing view.
    if (!loading && signals.length > 0 && globeRef.current) {
      globeRef.current.pointOfView({
        lat: signals[0].coordinates.lat,
        lng: signals[0].coordinates.lng,
        altitude: 1.8
      }, 1000);
    }
  }, [loading]);

  const handleSelectArticle = (id: string | null) => {
    setSelectedArticleId(id);
    if (id) {
      window.history.pushState({}, '', `?article=${id}`);
    } else {
      window.history.pushState({}, '', `?tab=articles`);
    }
  };

  const handleTabChange = (tab: 'globe' | 'articles') => {
    setActiveTab(tab);
    if (tab === 'articles') {
      window.history.pushState({}, '', `?tab=articles` + (selectedArticleId ? `&article=${selectedArticleId}` : ''));
    } else {
      window.history.pushState({}, '', '/');
    }
  };

  // Filter signals based on selected threat category and search text
  const query = searchTerm.trim().toLowerCase();
  const filteredSignals = signals.filter(s =>
    (selectedCategory === 'all' || s.category === selectedCategory) &&
    `${s.summary} ${s.region} ${s.source}`.toLowerCase().includes(query)
  );

  // Dynamic Marker Data for the Globe
  const pointsData = filteredSignals.map(s => {
    const isSelected = s.id === selectedSignalId;
    return {
      lat: s.coordinates.lat,
      lng: s.coordinates.lng,
      isSelected,
      color: CATEGORY_COLORS[s.category] || '#FF6B7A',
      id: s.id,
      signalRef: s
    };
  });

  // Connection lines for the open story only - drawing every story's lines at once hides the map
  const arcsData = filteredSignals.filter(s => s.id === selectedSignalId).flatMap(s => {
    return (s.connections || []).map(conn => {
      return {
        startLat: s.coordinates.lat,
        startLng: s.coordinates.lng,
        endLat: conn.targetCoords.lat,
        endLng: conn.targetCoords.lng,
        color: [CATEGORY_COLORS[s.category], '#F3EEFF'],
        altitude: 0.35,
        stroke: 1.0,
        dashLength: 0.6,
        dashGap: 0.15,
        dashAnimateTime: 1500
      };
    });
  });

  const focusSignal = (signal: Signal) => {
    setSelectedSignalId(signal.id);

    // Deep Zoom to the region
    if (globeRef.current) {
      globeRef.current.pointOfView({ ...signal.coordinates, altitude: 0.6 }, 1500);
    }
  };

  const handlePointClick = (signal: Signal) => {
    focusSignal(signal);
    if (isMobile) setActiveTab('news'); // Auto-switch to news on mobile when point is clicked
  };

  // Choosing the open story again closes it and zooms back out
  const handleSelect = (signal: Signal) => {
    if (signal.id !== selectedSignalId) return focusSignal(signal);
    setSelectedSignalId(null);
    globeRef.current?.pointOfView({ altitude: 2.5 }, 1000);
  };

  const handleShowOnGlobe = (signal: Signal) => {
    focusSignal(signal);
    if (isMobile) setActiveTab('globe');
  };

  const handleReadAnalysis = (id: string) => {
    setActiveTab('articles');
    handleSelectArticle(id);
  };

  // Builds a badge span for the tooltip using textContent (never innerHTML) since titles/sources
  // come from live RSS feeds and must not be interpreted as markup.
  const buildTooltipBadge = (text: string, color: string, background: string) => {
    const badge = document.createElement('span');
    badge.className = 'tooltip-badge';
    badge.style.color = color;
    badge.style.background = background;
    badge.textContent = text;
    return badge;
  };

  const showTooltip = (signal: Signal, anchorRect: DOMRect) => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;
    tooltip.innerHTML = '';
    tooltip.style.setProperty('--tooltip-color', CATEGORY_COLORS[signal.category]);
    tooltip.style.left = `${anchorRect.left + anchorRect.width / 2}px`;
    tooltip.style.top = `${anchorRect.top}px`;
    tooltip.style.display = 'block';

    const title = document.createElement('div');
    title.className = 'tooltip-title';
    title.textContent = signal.summary;
    tooltip.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'tooltip-meta';
    const categoryColor = CATEGORY_COLORS[signal.category];
    meta.appendChild(buildTooltipBadge(signal.category.toUpperCase(), categoryColor, `${categoryColor}18`));
    if (signal.source) {
      meta.appendChild(buildTooltipBadge(signal.source, 'var(--text-soft)', 'rgba(255,255,255,0.06)'));
    }
    tooltip.appendChild(meta);
  };

  const hideTooltip = () => {
    if (tooltipRef.current) tooltipRef.current.style.display = 'none';
  };

  // Builds the pulsing dot marker shown on the globe for each signal (raw DOM node - required by
  // react-globe.gl's htmlElement accessor). Hover is handled entirely via direct DOM mutation
  // (showTooltip/hideTooltip) rather than React state - triggering a Dashboard re-render here would
  // hand react-globe.gl a new pointsData/htmlElement identity, which rebuilds every marker (including
  // the one under the cursor), re-firing mouseenter and looping forever.
  const buildMarkerElement = (d: any) => {
    const el = document.createElement('div');
    el.className = 'globe-marker' + (d.isSelected ? ' selected' : '');
    const size = d.isSelected ? 18 : 12;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.setProperty('--marker-color', d.color);

    const ring = document.createElement('div');
    ring.className = 'marker-ring';
    const dot = document.createElement('div');
    dot.className = 'marker-dot';
    el.appendChild(ring);
    el.appendChild(dot);

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      handlePointClick(d.signalRef);
    });
    el.addEventListener('mouseenter', () => showTooltip(d.signalRef, el.getBoundingClientRect()));
    el.addEventListener('mouseleave', hideTooltip);

    return el;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: 'var(--ground)' }}>
      
      {/* Top Global Navigation Bar */}
      <header style={{
        height: '60px',
        backgroundColor: 'var(--surface)',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: isMobile ? '0 1rem' : '0 2rem',
        boxSizing: 'border-box',
        zIndex: 100,
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '0.8rem' : '1.5rem' }}>
          <h1 className="wordmark">
            <img src="/brand/logo-mark.svg" alt="" width={34} height={34} />
            Geopolitical Dashboard
          </h1>
          
          {/* Navigation Tabs - phones use the bottom bar instead */}
          {!isMobile && <nav style={{ display: 'flex', gap: '1.5rem' }}>
            <button className={`nav-tab${activeTab !== 'articles' ? ' active' : ''}`} onClick={() => handleTabChange('globe')}>Globe</button>
            <button className={`nav-tab${activeTab === 'articles' ? ' active' : ''}`} onClick={() => handleTabChange('articles')}>Library</button>
          </nav>}
        </div>

        {/* Global Action Header Items */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <a 
            href="https://t.me/IndiaWorldIntel" 
            target="_blank"
            rel="noreferrer"
            className="join-link"
          >
            Join on Telegram
          </a>
        </div>
      </header>

      {/* Main Content Area */}
      <div style={{ 
        flex: 1,
        display: 'flex', 
        flexDirection: isMobile ? 'column' : 'row',
        width: '100%', 
        overflow: 'hidden' 
      }}>
        {activeTab === 'articles' ? (
          <ArticlesView isMobile={isMobile} selectedArticleId={selectedArticleId} onSelectArticle={handleSelectArticle} />
        ) : (
          <>
            {/* Globe Container */}
            <div style={{ 
              flex: 1, 
              position: 'relative', 
              overflow: 'hidden', 
              display: isMobile && activeTab !== 'globe' ? 'none' : 'block' 
            }}>
              {loading ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="loading-spinner">Loading the globe...</div>
                </div>
              ) : (
                <Globe
                  ref={globeRef}
                  onGlobeReady={() => {
                    // The night map is too dark to recognise countries under the default lights
                    globeRef.current.lights().forEach((light: { intensity: number }) => { light.intensity *= 3; });
                  }}
                  globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
                  bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
                  backgroundColor="#0b0716"
                  
                  htmlElementsData={pointsData}
                  htmlLat="lat"
                  htmlLng="lng"
                  htmlAltitude={0.015}
                  htmlElement={buildMarkerElement}

                  arcsData={arcsData}
                  arcStartLat="startLat"
                  arcStartLng="startLng"
                  arcEndLat="endLat"
                  arcEndLng="endLng"
                  arcColor="color"
                  arcAltitude="altitude"
                  arcStroke="stroke"
                  arcDashLength="dashLength"
                  arcDashGap="dashGap"
                  arcDashAnimateTime="dashAnimateTime"

                  atmosphereColor="#9b7ff0"
                  atmosphereAltitude={0.2}
                  width={isMobile ? window.innerWidth : window.innerWidth - 400} // 400 = side panel
                  height={window.innerHeight - 60} // 60 = header
                />
              )}

              {/* Populated imperatively by showTooltip/hideTooltip - see buildMarkerElement. */}
              <div ref={tooltipRef} className="globe-tooltip" style={{ display: 'none' }} />
            </div>

            {/* Side Panel */}
            <div style={{ 
              display: !isMobile || activeTab === 'news' ? 'flex' : 'none',
              width: isMobile ? '100%' : 'auto',
              height: isMobile ? '100%' : '100%',
              flexShrink: 0
            }}>
              <SidePanel
                isMobile={isMobile}
                signals={filteredSignals}
                loading={loading}
                selectedSignalId={selectedSignalId}
                searchTerm={searchTerm}
                onSearch={setSearchTerm}
                onSelect={handleSelect}
                onShowOnGlobe={handleShowOnGlobe}
                onReadAnalysis={handleReadAnalysis}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            </div>
          </>
        )}
      </div>

      {/* Mobile Tab Switcher */}
      {isMobile && (
        <div style={{ 
          position: 'fixed', 
          bottom: '1.5rem', 
          left: '50%', 
          transform: 'translateX(-50%)', 
          zIndex: 1000,
          display: 'flex',
          gap: '0.5rem',
          background: 'rgba(24, 17, 43, 0.92)',
          padding: '0.4rem 0.6rem',
          borderRadius: '40px',
          border: '1px solid rgba(255,255,255,0.15)',
          backdropFilter: 'blur(15px)',
          boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
        }}>
          <button 
            onClick={() => {
              setActiveTab('globe');
              window.history.pushState({}, '', '/');
            }}
            style={{ 
              padding: '0.4rem 0.9rem', 
              borderRadius: '20px', 
              border: 'none', 
              background: activeTab === 'globe' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'globe' ? 'var(--ground)' : 'var(--text)',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            Map
          </button>
          <button 
            onClick={() => {
              setActiveTab('news');
              window.history.pushState({}, '', '/');
            }}
            style={{ 
              padding: '0.4rem 0.9rem', 
              borderRadius: '20px', 
              border: 'none', 
              background: activeTab === 'news' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'news' ? 'var(--ground)' : 'var(--text)',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            News
          </button>
          <button 
            onClick={() => handleTabChange('articles')}
            style={{ 
              padding: '0.4rem 0.9rem', 
              borderRadius: '20px', 
              border: 'none', 
              background: activeTab === 'articles' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'articles' ? 'var(--ground)' : 'var(--text)',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            Library
          </button>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
