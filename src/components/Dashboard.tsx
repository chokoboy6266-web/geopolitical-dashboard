import React, { useEffect, useState, useRef } from 'react';
import { fetchArticles, toSignals } from '../services/aiService';
import type { Signal } from '../services/aiService';
import SidePanel from './SidePanel';
import Globe from 'react-globe.gl';
import ArticlesView from './ArticlesView';
import ResearchView from './ResearchView';
import { CATEGORIES } from '../categories';

const Dashboard: React.FC = () => {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const globeRef = useRef<any>(null);

  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const isMobile = viewport.width < 768;
  const panelWidth = viewport.width < 1024 ? 360 : 400;
  const [activeTab, setActiveTab] = useState<'globe' | 'news' | 'articles' | 'research'>('globe');
  const [researchTopic, setResearchTopic] = useState<string>('');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  // Imperative (non-React-state) tooltip: hover must never trigger a Dashboard re-render, because
  // that would rebuild every marker DOM node (react-globe.gl treats a new pointsData/htmlElement
  // identity as "all markers changed"), which re-fires mouseenter on the node under the cursor and
  // loops forever.
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      if (window.innerWidth >= 768 && activeTab === 'news') setActiveTab('globe'); // Reset tab on desktop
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
      setResearchTopic(params.get('q') || '');
      if (params.get('tab') === 'research') return setActiveTab('research');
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
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    // Center the globe on the news itself once it loads, instead of the default Atlantic-facing view.
    const newest = signals.find(s => s.coordinates);
    if (!loading && newest && globeRef.current) {
      globeRef.current.pointOfView({
        ...newest.coordinates,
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

  const openResearch = (topic: string) => {
    setActiveTab('research');
    setResearchTopic(topic);
    window.history.pushState({}, '', `?tab=research${topic && `&q=${encodeURIComponent(topic)}`}`);
  };

  // Filter signals based on selected threat category and search text
  const query = searchTerm.trim().toLowerCase();
  const filteredSignals = signals.filter(s =>
    (selectedCategory === 'all' || s.category === selectedCategory) &&
    `${s.summary} ${s.region} ${s.source}`.toLowerCase().includes(query)
  );

  // Dynamic Marker Data for the Globe
  const pointsData = filteredSignals.filter(s => s.coordinates).map(s => {
    const isSelected = s.id === selectedSignalId;
    return {
      ...s.coordinates,
      isSelected,
      id: s.id,
      signalRef: s
    };
  });

  // Connection lines for the open story only - drawing every story's lines at once hides the map
  const arcsData = filteredSignals.filter(s => s.id === selectedSignalId).flatMap(s => {
    return s.connections.map(conn => {
      return {
        startLat: s.coordinates!.lat,
        startLng: s.coordinates!.lng,
        endLat: conn.lat,
        endLng: conn.lng,
        color: [CATEGORIES[s.category].color, '#F3EEFF'],
        altitude: 0.35,
        stroke: 0.4,
        dashLength: 0.6,
        dashGap: 0.15,
        dashAnimateTime: 1500
      };
    });
  });

  const focusSignal = (signal: Signal) => {
    setSelectedSignalId(signal.id);

    // Deep Zoom to the region
    if (signal.coordinates) {
      globeRef.current?.pointOfView({ ...signal.coordinates, altitude: 1.1 }, 1500);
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
    tooltip.style.setProperty('--tooltip-color', CATEGORIES[signal.category].color);
    tooltip.style.left = `${anchorRect.left + anchorRect.width / 2}px`;
    tooltip.style.top = `${anchorRect.top}px`;
    tooltip.style.display = 'block';

    const title = document.createElement('div');
    title.className = 'tooltip-title';
    title.textContent = signal.summary;
    tooltip.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'tooltip-meta';
    const categoryColor = CATEGORIES[signal.category].color;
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
    const { color, icon } = CATEGORIES[(d.signalRef as Signal).category];
    el.style.setProperty('--marker-color', color);
    // Riskier stories send out faster rings
    el.style.setProperty('--ring-time', `${4 - (d.signalRef.article.risk || 4) * 0.25}s`);
    // Safe to use innerHTML: only our own icons go in, never news text
    el.innerHTML = `<div class="marker-ring"></div><div class="marker-ring late"></div><div class="marker-sweep"></div>
      <div class="marker-icon"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg></div>`;

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      handlePointClick(d.signalRef);
    });
    el.addEventListener('mouseenter', () => showTooltip(d.signalRef, el.getBoundingClientRect()));
    el.addEventListener('mouseleave', hideTooltip);

    return el;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100dvh', overflow: 'hidden', backgroundColor: 'var(--ground)' }}>
      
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
            <span>
              Geopolitical Dashboard
              <small>Created by Shivam</small>
            </span>
          </h1>
          
          {/* Navigation Tabs - phones use the bottom bar instead */}
          {!isMobile && <nav style={{ display: 'flex', gap: '1.5rem' }}>
            <button className={`nav-tab${activeTab === 'globe' ? ' active' : ''}`} onClick={() => handleTabChange('globe')}>Globe</button>
            <button className={`nav-tab${activeTab === 'research' ? ' active' : ''}`} onClick={() => openResearch(researchTopic)}>Research</button>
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
        minHeight: 0,
        display: 'flex', 
        flexDirection: isMobile ? 'column' : 'row',
        width: '100%', 
        overflow: 'hidden' 
      }}>
        {activeTab === 'research' ? (
          <ResearchView topic={researchTopic} onSearch={openResearch} />
        ) : activeTab === 'articles' ? (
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
                  width={isMobile ? viewport.width : viewport.width - panelWidth}
                  height={viewport.height - (isMobile ? 120 : 60)} // 60 = header, and another 60 for the phone tab bar
                />
              )}

              {/* Populated imperatively by showTooltip/hideTooltip - see buildMarkerElement. */}
              <div ref={tooltipRef} className="globe-tooltip" style={{ display: 'none' }} />
            </div>

            {/* Side Panel */}
            <div style={{ 
              display: !isMobile || activeTab === 'news' ? 'flex' : 'none',
              width: isMobile ? '100%' : panelWidth,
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
                onResearch={openResearch}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            </div>
          </>
        )}
      </div>

      {/* Mobile Tab Switcher */}
      {isMobile && (
        <nav className="tab-bar">
          <button className={activeTab === 'globe' ? 'active' : ''} onClick={() => { setActiveTab('globe'); window.history.pushState({}, '', '/'); }}>Map</button>
          <button className={activeTab === 'news' ? 'active' : ''} onClick={() => { setActiveTab('news'); window.history.pushState({}, '', '/'); }}>News</button>
          <button className={activeTab === 'research' ? 'active' : ''} onClick={() => openResearch(researchTopic)}>Research</button>
          <button className={activeTab === 'articles' ? 'active' : ''} onClick={() => handleTabChange('articles')}>Library</button>
        </nav>
      )}
    </div>
  );
};

export default Dashboard;
