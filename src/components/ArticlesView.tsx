import React, { useState, useEffect } from 'react';
import { fetchArticles, withoutSource } from '../services/aiService';
import type { Article } from '../services/aiService';

interface ArticlesViewProps {
  isMobile: boolean;
  selectedArticleId: string | null;
  onSelectArticle: (id: string | null) => void;
}

const ArticlesView: React.FC<ArticlesViewProps> = ({ isMobile, selectedArticleId, onSelectArticle }) => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    const loadArticles = async () => {
      setLoading(true);
      const data = await fetchArticles();
      setArticles(data);
      setLoading(false);
    };
    loadArticles();
  }, []);

  const filteredArticles = articles.filter(art => 
    art.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    art.telegramAnalysis.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const currentArticle = articles.find(art => art.id === selectedArticleId) || articles[0];

  // Phones have no room for both: show the list, then the chosen article full screen.
  const showList = !isMobile || !selectedArticleId;
  const showReader = !isMobile || Boolean(selectedArticleId);

  // Custom renderer for structured realist article sections
  const renderArticleContent = (content: string) => {
    if (!content) return null;
    
    // Split content by headers
    const sections = content.split(/(?=# )/g);
    
    return sections.map((sec, idx) => {
      const lines = sec.trim().split('\n');
      const title = lines[0].replace('# ', '').trim();
      const body = lines.slice(1).join('\n').trim();
      
      if (!title) return null;

      return (
        <section key={idx}>
          <h2>{title}</h2>
          <p>{body}</p>
        </section>
      );
    });
  };

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: 'var(--ground)', color: 'var(--text)' }}>
      
      {/* Sidebar List */}
      <div style={{ 
        width: isMobile ? '100%' : '320px', 
        borderRight: '1px solid rgba(255,255,255,0.05)', 
        display: showList ? 'flex' : 'none', 
        flexDirection: 'column', 
        height: '100%',
        backgroundColor: 'var(--surface)',
        flexShrink: 0
      }}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', margin: '0 0 1rem 0' }}>Strategic Library</h2>
          <input 
            type="text" 
            placeholder="Search articles..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '0.6rem 1rem', 
              borderRadius: '8px', 
              border: '1px solid rgba(255,255,255,0.1)', 
              backgroundColor: 'var(--field)', 
              color: 'var(--text)',
              fontSize: '0.85rem' 
            }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '1rem 1rem 6rem' : '1rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', color: 'var(--text-quiet)', marginTop: '2rem' }}>Loading articles...</div>
          ) : filteredArticles.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-quiet)', marginTop: '2rem' }}>No articles found.</div>
          ) : (
            filteredArticles.map(art => {
              const isActive = currentArticle && art.id === currentArticle.id;
              return (
                <div 
                  key={art.id}
                  onClick={() => onSelectArticle(art.id)}
                  style={{ 
                    padding: '1rem', 
                    borderRadius: '8px', 
                    cursor: 'pointer', 
                    backgroundColor: isActive ? 'rgba(255, 138, 61, 0.1)' : 'transparent',
                    border: isActive ? '1px solid rgba(255, 138, 61, 0.3)' : '1px solid transparent',
                    marginBottom: '0.5rem',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <h4 style={{ 
                    margin: '0 0 0.5rem 0', 
                    fontSize: '0.9rem', 
                    fontWeight: '700', 
                    color: isActive ? 'var(--accent)' : 'var(--text)',
                    lineHeight: '1.4'
                  }}>
                    {withoutSource(art.title)}
                  </h4>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-quiet)' }}>
                    <span>{art.source}</span>
                    <span>{new Date(art.date).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Reader Panel */}
      <div style={{ flex: 1, display: showReader ? 'flex' : 'none', flexDirection: 'column', height: '100%', overflowY: 'auto', backgroundColor: 'var(--ground)' }}>
        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-quiet)' }}>
            Loading article...
          </div>
        ) : !currentArticle ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-quiet)' }}>
            Select an article from the library to begin reading.
          </div>
        ) : (
          <div style={{ padding: isMobile ? '1.25rem 1.25rem 6rem' : '2.5rem max(2rem, 8%)', maxWidth: '820px', margin: '0 auto', width: '100%' }}>
            {isMobile && (
              <button
                onClick={() => onSelectArticle(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.9rem', padding: '0.5rem 0', marginBottom: '0.5rem', cursor: 'pointer' }}
              >
                ← All articles
              </button>
            )}

            {/* Creator masthead */}
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 'bold', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--accent)' }}>
                Shivam Punjabi
              </span>
            </div>

            {/* Header metadata */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '1rem' }}>
              <span style={{ 
                background: 'rgba(255, 138, 61, 0.15)', 
                color: 'var(--accent)', 
                fontSize: '0.7rem', 
                padding: '0.2rem 0.6rem', 
                borderRadius: '4px', 
                fontWeight: 'bold',
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}>
                Strategic Analysis
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)' }}>
                {new Date(currentArticle.date).toLocaleDateString(undefined, { dateStyle: 'long' })}
              </span>
            </div>

            {/* Title */}
            <h1 className="article-title" style={{ 
              fontSize: isMobile ? '2rem' : '3rem', 
              color: 'var(--text)', 
              lineHeight: '1.08',
              margin: '0 0 1.5rem 0'
            }}>
              {withoutSource(currentArticle.title)}
            </h1>

            {/* Author/Source Badge & Share buttons */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              flexWrap: 'wrap',
              gap: '1rem',
              paddingBottom: '1.5rem', 
              borderBottom: '1px solid rgba(255,255,255,0.05)',
              marginBottom: '2rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{ 
                  width: '32px', 
                  height: '32px', 
                  borderRadius: '50%', 
                  background: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 'bold',
                  color: 'var(--ground)'
                }}>
                  SP
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-quiet)' }}>Creator</div>
              </div>

              {/* Share links */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`🚨 Shivam Punjabi Intel Digest: ${currentArticle.title}\n\nRead the full report here: `)}${encodeURIComponent(window.location.href)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ 
                    background: 'rgba(255,255,255,0.05)', 
                    border: '1px solid rgba(255,255,255,0.1)', 
                    color: 'var(--text)', 
                    padding: '0.4rem 0.8rem', 
                    borderRadius: '6px', 
                    fontSize: '0.75rem', 
                    textDecoration: 'none',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  Share on X
                </a>
                <a 
                  href={`https://wa.me/?text=${encodeURIComponent(`🚨 Shivam Punjabi Intel Digest: ${currentArticle.title}\n\nRead the full report here: `)}${encodeURIComponent(window.location.href)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ 
                    background: 'rgba(37, 211, 102, 0.1)', 
                    border: '1px solid rgba(37, 211, 102, 0.2)', 
                    color: '#25D366', 
                    padding: '0.4rem 0.8rem', 
                    borderRadius: '6px', 
                    fontSize: '0.75rem', 
                    textDecoration: 'none',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  WhatsApp
                </a>
                <a 
                  href={currentArticle.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ 
                    background: 'rgba(255, 255, 255, 0.02)', 
                    border: '1px solid rgba(255,255,255,0.05)', 
                    color: 'var(--text-soft)', 
                    padding: '0.4rem 0.8rem', 
                    borderRadius: '6px', 
                    fontSize: '0.75rem', 
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  Original Source
                </a>
              </div>
            </div>

            {/* Quick Summary Block */}
            <p className="article-brief">{currentArticle.telegramAnalysis}</p>

            {/* Markdown rendered sections */}
            <div className="article-body">
              {renderArticleContent(currentArticle.fullArticle)}
            </div>

          </div>
        )}
      </div>

    </div>
  );
};

export default ArticlesView;
