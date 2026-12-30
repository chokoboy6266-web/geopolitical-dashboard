import React, { useEffect, useState } from 'react';

interface Headline {
  title: string;
  link: string;
  date: string;
  country: string;
  outlet: string;
  ownership?: string;
}

interface ResearchViewProps {
  topic: string;
  onSearch: (topic: string) => void;
}

const IDEAS = ['Strait of Hormuz', 'Taiwan', 'Semiconductors', 'India China border'];

const TOOLS: { label: string; links: [string, string][] }[] = [
  { label: 'Background', links: [
    ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='],
    ['Google Scholar', 'https://scholar.google.com/scholar?q='],
    ['UN documents', 'https://digitallibrary.un.org/search?p=']
  ] },
  { label: 'Photos and footage', links: [
    ['Wikimedia Commons', 'https://commons.wikimedia.org/w/index.php?search='],
    ['Internet Archive', 'https://archive.org/search?query='],
    ['US military (DVIDS)', 'https://www.dvidshub.net/search/?q=']
  ] },
  { label: 'What people search and watch', links: [
    ['Google Trends', 'https://trends.google.com/trends/explore?q='],
    ['YouTube', 'https://www.youtube.com/results?search_query=']
  ] }
];

const PAGE_SIZE = 40;

const formatDate = (date: string) => new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const monthOf = (date: string) => new Date(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

const Results: React.FC<{ topic: string }> = ({ topic }) => {
  const [headlines, setHeadlines] = useState<Headline[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [country, setCountry] = useState('All');
  const [oldestFirst, setOldestFirst] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let current = true;
    fetch(`/api/research?q=${encodeURIComponent(topic)}`)
      .then(res => res.ok ? res.json() : Promise.reject(res.status))
      .then(data => { if (current) setHeadlines(data.headlines); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [topic]);

  if (failed) return <p className="research-status">The news search is busy right now. Try again in a few minutes. The links above still work.</p>;
  if (!headlines) return <p className="research-status">Searching news from 15 countries...</p>;
  if (headlines.length === 0) return <p className="research-status">No headlines found. Try fewer or simpler words.</p>;

  const counts = new Map<string, number>();
  for (const h of headlines) counts.set(h.country, (counts.get(h.country) || 0) + 1);

  const matching = headlines.filter(h => country === 'All' || h.country === country);
  const shown = (oldestFirst ? [...matching].reverse() : matching).slice(0, limit);

  const copySources = async () => {
    const lines = shown.map(h => `${h.outlet}${h.ownership ? `, ${h.ownership.toLowerCase()}` : ''} (${h.country}), ${formatDate(h.date)}: "${h.title}" ${h.link}`);
    await navigator.clipboard.writeText(`Sources on "${topic}"\n\n${lines.join('\n\n')}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="chips">
        {[['All', headlines.length] as const, ...[...counts].sort((a, b) => b[1] - a[1])].map(([name, count]) => (
          <button key={name} className={name === country ? 'active' : ''} aria-pressed={name === country} onClick={() => { setCountry(name); setLimit(PAGE_SIZE); }}>
            {name} {count}
          </button>
        ))}
      </div>

      <div className="research-actions">
        <span>{matching.length} headlines from the past year</span>
        <button onClick={() => setOldestFirst(!oldestFirst)}>{oldestFirst ? 'Show newest first' : 'Show oldest first'}</button>
        <button onClick={copySources}>{copied ? 'Copied' : `Copy ${shown.length} sources`}</button>
      </div>

      <ol className="timeline">
        {shown.map((h, i) => (
          <React.Fragment key={h.link}>
            {(i === 0 || monthOf(h.date) !== monthOf(shown[i - 1].date)) && <li className="timeline-month">{monthOf(h.date)}</li>}
            <li>
              <span className="story-meta">{formatDate(h.date)} · {h.country} · {h.outlet}{h.ownership && ` · ${h.ownership}`}</span>
              <a href={h.link} target="_blank" rel="noopener noreferrer">{h.title}</a>
            </li>
          </React.Fragment>
        ))}
      </ol>
      {matching.length > limit && <button className="show-more" onClick={() => setLimit(limit + PAGE_SIZE)}>Show more</button>}
    </>
  );
};

const ResearchView: React.FC<ResearchViewProps> = ({ topic, onSearch }) => {
  const search = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('topic')).trim();
    if (text) onSearch(text);
  };

  return (
    <div className="research">
      <div className="research-inner">
        <h1 className="article-title">Research any topic</h1>
        <p className="research-intro">See how media in up to 15 countries covered it over the past year, with dates and links you can cite.</p>

        <form onSubmit={search}>
          <input key={topic} name="topic" type="search" aria-label="Topic to research" placeholder="Type a topic, place or person" defaultValue={topic} maxLength={80} />
          <button type="submit">Search</button>
        </form>

        {!topic && (
          <div className="chips">
            {IDEAS.map(idea => <button key={idea} onClick={() => onSearch(idea)}>{idea}</button>)}
          </div>
        )}

        {topic && (
          <>
            <dl className="tools">
              {TOOLS.map(({ label, links }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  {links.map(([name, url]) => <dd key={name}><a href={url + encodeURIComponent(topic)} target="_blank" rel="noopener noreferrer">{name} ↗</a></dd>)}
                </div>
              ))}
            </dl>
            <Results key={topic} topic={topic} />
          </>
        )}
      </div>
    </div>
  );
};

export default ResearchView;
