'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import games from '../data/games.json';
import translations from '../data/translations.json';
import { pageSizeForGrid } from '../lib/catalog-pagination';

const languages = { vi:'Tiếng Việt', en:'English', zh:'中文', es:'Español', hi:'हिन्दी', ar:'العربية', fr:'Français', pt:'Português', ru:'Русский', ja:'日本語', ko:'한국어', it:'Italiano' };
const groups = [
  {index:1, keys:['puzzle','jigsaw-puzzles']}, {index:2, keys:['shooter']},
  {index:3, keys:['arcade']}, {index:4, keys:['match-3']}, {index:5, keys:['memory']},
  {index:6, keys:['trivia']}, {index:7, keys:['girls']}, {index:8, keys:['sports','soccer']},
  {index:9, keys:['racing']}, {index:10, keys:['card','solitaire']},
  {index:12, keys:['adventure']}, {index:13, keys:['platformer']},
  {index:14, keys:['2048']}, {index:15, keys:['stickman']},
];


function CategoryRow({ title, items, card, labels, onShowAll }) {
  const row = useRef(null);
  const scroll = direction => {
    const el = row.current;
    if (el) el.scrollBy({ left: direction * Math.max(200, el.clientWidth * 0.8), behavior: 'smooth' });
  };
  return <section className="category-row" aria-label={title}>
    <div className="category-row-heading"><h2>{title}</h2><div className="category-arrows">
      <button type="button" onClick={() => scroll(-1)} aria-label={`${labels[9]}: ${title}`}>‹</button>
      <button type="button" onClick={() => scroll(1)} aria-label={`${labels[10]}: ${title}`}>›</button>
    </div></div>
    <div className="category-scroll" ref={row} tabIndex={0} aria-label={title}>
      {items.map(card)}
      {items.length > 0 && <button type="button" className="show-all" onClick={onShowAll}>{labels[7]}</button>}
    </div>
  </section>;
}

export default function Home() {
  const [lang, setLang] = useState('vi');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [pageSize, setPageSize] = useState(4);
  const gridRef = useRef(null);
  const [page, setPage] = useState(1);
  const [game, setGame] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [recent, setRecent] = useState([]);
  const t = translations[lang];
  useEffect(() => {
    try {
      const saved = localStorage.getItem('playcombo-language');
      if (translations[saved]) setLang(saved);
      const stored = JSON.parse(localStorage.getItem('playcombo-next-recent') || '[]');
      if (Array.isArray(stored)) setRecent(stored.filter(url => typeof url === 'string').slice(0, 10));
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('playcombo-language', lang); } catch {}
  }, [lang]);
  useEffect(() => { setPage(1); }, [query, category, pageSize]);
  const showGrid = Boolean(category || query.trim());
  useEffect(() => {
    const grid = gridRef.current;
    if (!showGrid || !grid) return;
    const update = () => {
      const size = pageSizeForGrid(window.getComputedStyle(grid).gridTemplateColumns);
      setPageSize(size);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [showGrid]);
  useEffect(() => {
    if (!game) return;
    const onKey = event => { if (event.key === 'Escape') { setGame(null); setPlaying(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);
  const filtered = useMemo(() => {
    const group = groups.find(x => String(x.index) === category);
    const term = query.trim().toLocaleLowerCase();
    return games.filter(g => (!group || group.keys.includes((g.categoria || '').toLowerCase())) && (!term || (g.titolo || '').toLocaleLowerCase().includes(term)));
  }, [category, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const recentGames = recent.map(url => games.find(g => g.url === url)).filter(Boolean);
  function openGame(g) { setGame(g); setPlaying(false); }
  function playGame() {
    const updated = [game.url, ...recent.filter(url => url !== game.url)].slice(0, 10);
    setRecent(updated); try { localStorage.setItem('playcombo-next-recent', JSON.stringify(updated)); } catch {}
    setPlaying(true);
  }
  function card(g, i) {
    return <button className="game-card" type="button" key={`${g.url}-${i}`} onClick={() => openGame(g)}>
      {/* Game artwork is hosted by the original provider. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={g.img} alt="" loading="lazy" /><span>{g.titolo}</span>
    </button>;
  }
  return <main>
    <header className="toolbar">
      <a className="brand" href="/" aria-label="Game9K"><span>▶</span> GAME<span>9K</span></a>
      <label className="language"><span>🌐</span><span className="sr-only">Language</span><select value={lang} onChange={e => setLang(e.target.value)}>{Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
    </header>
    <section className="intro"><p className="eyebrow">PLAY · DISCOVER · REPEAT</p><h1>{t[0]}</h1><p>{t[1]}</p></section>
    <section className="controls" aria-label={t[4]}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t[2]} aria-label={t[2]} type="search" />
      <select value={category} onChange={e => setCategory(e.target.value)} aria-label={t[4]}><option value="">{t[4]}</option>{groups.map(group => <option key={group.index} value={group.index}>{t[13][group.index]}</option>)}</select>
    </section>
    {recentGames.length > 0 && !query && !category && <section className="recent"><h2>{t[5]}</h2><div className="recent-list">{recentGames.map(card)}</div></section>}
    {showGrid ? <section className="catalog" aria-label={t[0]}><div className="catalog-header"><h2>{category ? t[13][Number(category)] : t[0]}</h2><span>{filtered.length}</span></div>
      <div className="game-grid" ref={gridRef}>{filtered.slice((page - 1) * pageSize, page * pageSize).map(card)}</div>
      {pages > 1 && <nav className="pagination"><button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} aria-label={t[11]}>‹</button><span>{page} / {pages}</span><button type="button" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages} aria-label={t[12]}>›</button></nav>}
    </section> : <div className="category-list">
      {groups.filter(group => !category || String(group.index) === category).map(group => <CategoryRow key={group.index} title={t[13][group.index]} labels={t}
        items={games.filter(g => group.keys.includes((g.categoria || '').toLowerCase()))} card={card}
        onShowAll={() => { setCategory(String(group.index)); setPage(1); }} />)}
    </div>}
    {game && <div className="overlay" onClick={() => { setGame(null); setPlaying(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-label={game.titolo} onClick={e => e.stopPropagation()}><button className="close" onClick={() => { setGame(null); setPlaying(false); }} aria-label={t[8]}>×</button>{playing ? <iframe title={game.titolo} src={game.url} allowFullScreen referrerPolicy="no-referrer" /> : <div className="game-info"><h2>{game.titolo}</h2><p>{game.desc}</p><button className="play" onClick={playGame}>{t[6]}</button></div>}</section></div>}
  </main>;
}
