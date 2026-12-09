'use client';
import { useEffect, useRef, useState } from 'react';
import { createStudioLoadScope } from '../../lib/studio-load-scope';
import { HISTORY_COLUMNS, changedLabel, eventLabel, historyNote, sortHistory } from '../../lib/studio-history';
import { studioStatusLabel } from './studio-profile';
import listLoading from '../../data/list-loading-translations.json';
import texts from '../../data/studio-history-translations.json';

// The review log is append-only on the server; this list is read-only.
export default function StudioHistory({ client, lang, studioId }) {
  const t = texts[lang];
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(null);
  const live = useRef(false), sequence = useRef(0), read = useRef(null);
  const formatList = new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' });

  async function load() {
    const generation = ++sequence.current;
    read.current?.cancel();
    const scope = createStudioLoadScope(); read.current = scope;
    setLoading(true); setLoadError(null);
    try {
      const { data, error } = await scope.wait(() => client.from('game9k_studio_history')
        .select(HISTORY_COLUMNS).eq('studio_id', studioId)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .limit(50).abortSignal(scope.signal));
      if (!live.current || generation !== sequence.current) return;
      if (error) { setLoadError(error.message || 'Unavailable'); return; }
      setRows(sortHistory(data));
    } catch {
      if (live.current && generation === sequence.current) setLoadError('__timeout__');
    } finally {
      scope.finish(); if (read.current === scope) read.current = null;
      if (live.current && generation === sequence.current) setLoading(false);
    }
  }
  useEffect(() => {
    live.current = true; void load();
    return () => { live.current = false; sequence.current++; read.current?.cancel(); read.current = null; };
  }, [studioId]);

  if (!studioId) return null;
  return <section className="studio-history" aria-labelledby="studio-history-title">
    <h3 id="studio-history-title">{t[6]}</h3>
    {loading && <p className="studio-list-loading" role="status"><span aria-hidden="true" />{listLoading[lang]}</p>}
    {!loading && loadError && <p className="studio-message studio-message--error" role="status">
      {loadError === '__timeout__' ? listLoading[lang] : loadError}
      <button type="button" className="action-secondary" onClick={() => { void load(); }}>{t[6]}</button>
    </p>}
    {!loading && !loadError && !rows.length && <p className="studio-empty">{t[7]}</p>}
    {!loading && !loadError && rows.length > 0 && <ol className="studio-history-list">
      {rows.map(row => <li key={row.id} className="studio-history-event" data-event={row.event_type}>
        <p className="studio-history-heading">
          <strong>{eventLabel(t, row.event_type)}</strong>
          <span className="status-label" data-status={row.status}>{studioStatusLabel(t, row.status)}</span>
        </p>
        <p className="studio-history-meta">
          <span>{changedLabel(t, row.changed_fields, formatList.format.bind(formatList))}</span>
          {' · '}
          <time dateTime={row.created_at}>{new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.created_at))}</time>
          {' · '}
          <span className="studio-history-actor">{row.actor_id ? <bdi>{String(row.actor_id).slice(0, 8)}</bdi> : t[8]}</span>
        </p>
        {historyNote(row) && <p className="studio-history-note" dir="auto">{t[12]} {historyNote(row)}</p>}
      </li>)}
    </ol>}
    <p className="form-guidance">{t[15]}</p>
  </section>;
}
