import React from 'react';
import type { Article } from '../services/aiService';

type CountryViewsProps = Required<Pick<Article, 'coverage'>> & Pick<Article, 'agree' | 'differ'>;

// How each country's media reported one incident. Built from headlines only, and says so.
const CountryViews: React.FC<CountryViewsProps> = ({ coverage, agree, differ }) => (
  <section className="views">
    {differ && <p className="views-point"><strong>Where they differ</strong>{differ}</p>}
    {agree && <p className="views-point"><strong>Where they agree</strong>{agree}</p>}
    <ul>
      {coverage.map(view => (
        <li key={view.country}>
          <div className="views-country">
            {view.country}
            <span>{view.outlet}{view.ownership && ` · ${view.ownership}`}</span>
          </div>
          <p>{view.framing}</p>
          <a href={view.link} target="_blank" rel="noopener noreferrer">“{view.title}” ↗</a>
        </li>
      ))}
    </ul>
    <p className="views-note">AI comparison of headlines, not full articles. Open the links to check.</p>
  </section>
);

export default CountryViews;
