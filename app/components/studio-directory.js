'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase as client } from './supabase-client';
import { createStudioLoadScope } from '../../lib/studio-load-scope';
import { fetchAllPages, pageSlice } from '../../lib/studio-pagination';
import { useLanguage } from './language';
import texts from '../../data/studio-directory-translations.json';
import listLoading from '../../data/list-loading-translations.json';

// Anonymous visitors can only read approved profiles and public columns; the
// filter is repeated here so a policy change cannot widen what is listed.
const PUBLIC_COLUMNS = 'id,name,description,website,created_at';

export default function StudioDirectory() {
  const { lang } = useLanguage();
  const t = texts[lang];
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState(null), [page, setPage] = useState(1);
  const live = useRef(false), sequence = useRef(0), read = useRef(null);
  async function load() {
    if (!client) { setLoading(false); return; }
    const generation = ++sequence.current;
    read.current?.cancel();
    const scope = createStudioLoadScope(); read.current = scope;
    setLoading(true); setError(null);
    try {
      const result = await scope.wait(() => fetchAllPages((start, end) => client.from('game9k_studios')
        .select(PUBLIC_COLUMNS).eq('status', 'approved').order('name').order('id').range(start, end), 500, scope.signal));
      if (!live.current || generation !== sequence.current) return;
      if (result.error) { setError(result.error.message || 'Unavailable'); return; }
      const seen = new Set();
      if (!Array.isArray(result.data) || result.data.some(row => !row?.id || seen.has(row.id))) { setError('Unavailable'); return; }
      setRows(result.data);
    } catch {
      if (live.current && generation === sequence.current) setError('__timeout__');
    } finally {
      scope.finish(); if (read.current === scope) read.current = null;
      if (live.current && generation === sequence.current) setLoading(false);
    }
  }
  useEffect(() => {
    live.current = true; void load();
    return () => { live.current = false; sequence.current++; read.current?.cancel(); };
  }, []);
  const slice = { ...pageSlice(rows, page), total: rows.length };
  return <section className="studio-panel" id="studio-directory">
    {loading && <p className="studio-list-loading" role="status"><span aria-hidden="true" />{t[3]}</p>}
    {!loading && error && <p className="studio-message studio-message--error" role="status">{t[4]} {error === '__timeout__' ? listLoading[lang] : error} <button type="button" className="action-secondary" onClick={() => { void load(); }}>{t[5]}</button></p>}
    {!loading && !error && !rows.length && <p className="studio-empty">{t[2]}</p>}
    {!loading && !error && slice.items.map(row => <article className="studio-card studio-directory-card" key={row.id}>
      <div className="studio-submission-heading"><h3><bdi>{row.name}</bdi></h3></div>
      {row.description && <p dir="auto">{row.description}</p>}
      {row.website && <p className="studio-submission-links"><a href={row.website} target="_blank" rel="noreferrer noopener">{row.website} ↗</a></p>}
    </article>)}
    {slice.pages > 1 && <nav className="studio-pagination" aria-label={t[6]}>
      <button type="button" disabled={slice.current === 1} onClick={() => setPage(slice.current - 1)}>‹</button>
      <span aria-live="polite">{slice.current} / {slice.pages} · {slice.total}</span>
      <button type="button" disabled={slice.current === slice.pages} onClick={() => setPage(slice.current + 1)}>›</button>
    </nav>}
  </section>;
}
