'use client';
import { useEffect, useRef, useState } from 'react';
import { createStudioLoadScope } from '../../lib/studio-load-scope';
import { fetchAllPages, pageSlice } from '../../lib/studio-pagination';
import { studioAdminNoticeTone } from '../../lib/notice-tone';
import texts from '../../data/studio-admin-translations.json';
import profileTexts from '../../data/studio-profile-translations.json';
import listLoading from '../../data/list-loading-translations.json';
import historyTexts from '../../data/studio-history-translations.json';
import { eventLabel } from '../../lib/studio-history';
import StudioHistory from './studio-history';

const ADMIN_COLUMNS = 'id,user_id,name,description,website,status,rejection_reason,submitted_at,reviewed_at,updated_at';
const STATUS_KEYS = { draft: 8, pending: 9, approved: 10, rejected: 11, suspended: 12 };

export function studioStatusText(t, status) {
  return t[STATUS_KEYS[status]] || status;
}

// Counts reuse the submissions the review page already loaded; the panel does
// not issue one query per studio.
function countByStudio(submissions) {
  return submissions.reduce((counts, row) => {
    if (row?.studio_id) counts[row.studio_id] = (counts[row.studio_id] || 0) + 1;
    return counts;
  }, {});
}

function Pagination({ slice, label, onPage }) {
  if (slice.pages < 2) return null;
  return <nav className="studio-pagination" aria-label={label}>
    <button type="button" disabled={slice.current === 1} onClick={() => onPage(slice.current - 1)}>‹</button>
    <span aria-live="polite">{slice.current} / {slice.pages} · {slice.total}</span>
    <button type="button" disabled={slice.current === slice.pages} onClick={() => onPage(slice.current + 1)}>›</button>
  </nav>;
}

export default function StudioAdmin({ client, user, submissions, lang }) {
  const t = texts[lang], pt = profileTexts[lang], ht = historyTexts[lang];
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(null);
  const [filter, setFilter] = useState('');
  const [reasons, setReasons] = useState({}), [notice, setNotice] = useState(null), [busy, setBusy] = useState(false);
  const [pendingPage, setPendingPage] = useState(1), [allPage, setAllPage] = useState(1);
  // One summary call for the whole list; the detail panel reads on demand.
  const [lastEvents, setLastEvents] = useState({});
  const [openHistory, setOpenHistory] = useState(null);
  const live = useRef(false), sequence = useRef(0), read = useRef(null), write = useRef(null), locked = useRef(false);
  const counts = countByStudio(submissions);

  // A summary failure must not hide the profiles: the list is still valid, it
  // simply cannot show the last event yet.
  async function loadSummary(generation) {
    try {
      const { data, error } = await client.rpc('game9k_studio_history_summary');
      if (!live.current || generation !== sequence.current || error || !Array.isArray(data)) return;
      setLastEvents(Object.fromEntries(data.map(row => [row.studio_id, row])));
    } catch { /* the list stays usable without the summary */ }
  }

  async function load() {
    const generation = ++sequence.current;
    read.current?.cancel();
    const scope = createStudioLoadScope(); read.current = scope;
    setLoading(true); setLoadError(null);
    try {
      const result = await scope.wait(() => fetchAllPages((start, end) => client.from('game9k_studios')
        .select(ADMIN_COLUMNS).order('updated_at', { ascending: false }).order('id', { ascending: false }).range(start, end), 500, scope.signal));
      if (!live.current || generation !== sequence.current) return;
      if (result.error) { setLoadError(result.error.message || 'Unavailable'); return; }
      // A repeated or missing ID means the paged read cannot be trusted.
      const seen = new Set();
      if (!Array.isArray(result.data) || result.data.some(row => !row?.id || seen.has(row.id))) { setLoadError('Unavailable'); return; }
      setRows(result.data);
      await loadSummary(generation);
    } catch {
      if (live.current && generation === sequence.current) setLoadError('__timeout__');
    } finally {
      scope.finish(); if (read.current === scope) read.current = null;
      if (live.current && generation === sequence.current) setLoading(false);
    }
  }
  useEffect(() => {
    live.current = true; void load();
    return () => { live.current = false; sequence.current++; read.current?.cancel(); write.current?.cancel(); write.current = null; locked.current = false; };
  }, [user.id]);

  async function decide(item, decision) {
    if (locked.current) return;
    const reason = (reasons[item.id] || '').trim();
    if (decision !== 'approve') {
      if (!reason) return;
      if (!window.confirm((decision === 'reject' ? t[19] : t[20]).replace('{studio}', item.name))) return;
    }
    locked.current = true; setBusy(true); setNotice(null);
    const scope = createStudioLoadScope(); write.current = scope;
    try {
      const result = await scope.wait(() => client.rpc('game9k_review_studio', {
        p_studio_id: item.id, p_expected_admin_id: user.id, p_decision: decision, p_reason: decision === 'approve' ? null : reason,
      }).abortSignal(scope.signal));
      if (!live.current || write.current !== scope) return;
      // A failed response cannot prove whether the decision reached the server.
      if (result?.error) { setNotice({ uncertain: true, itemId: item.id }); return; }
      setReasons(prev => { const next = { ...prev }; delete next[item.id]; return next; });
      setNotice({ key: decision === 'approve' ? 21 : decision === 'reject' ? 22 : 23, itemId: item.id });
    } catch {
      if (live.current && write.current === scope) setNotice({ uncertain: true, itemId: item.id });
    } finally {
      scope.finish(); if (write.current === scope) write.current = null; locked.current = false;
      if (live.current) setBusy(false);
    }
    if (live.current) await load();
  }

  function card(row) {
    const pending = row.status === 'pending', approved = row.status === 'approved';
    return <article className="studio-card studio-directory-card" key={row.id}>
      <div className="studio-submission-heading">
        <h3><bdi>{row.name}</bdi></h3>
        <p><span className="status-label" data-status={row.status}>{studioStatusText(pt, row.status)}</span></p>
      </div>
      {row.description && <p dir="auto">{row.description}</p>}
      {row.website && <p>{t[18]} <bdi>{row.website}</bdi></p>}
      <p>{t[17]} {new Intl.NumberFormat(lang).format(counts[row.id] || 0)}</p>
      {row.rejection_reason && <div className="review-reason"><strong>{pt[14]}</strong><p dir="auto">{row.rejection_reason}</p></div>}
      {lastEvents[row.id] && <p className="studio-history-summary">
        {t[27]} <bdi>{eventLabel(ht, lastEvents[row.id].last_event)}</bdi>
        {' · '}<time dateTime={lastEvents[row.id].last_at}>{new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastEvents[row.id].last_at))}</time>
        {' · '}<span className="studio-history-count">{lastEvents[row.id].events}</span>
      </p>}
      <button type="button" className="action-secondary studio-history-toggle" aria-expanded={openHistory === row.id}
        onClick={() => setOpenHistory(openHistory === row.id ? null : row.id)}>
        {t[28]}<span className="sr-only"> — <bdi>{row.name}</bdi></span>
      </button>
      {openHistory === row.id && <StudioHistory client={client} lang={lang} studioId={row.id} />}
      {pending && <div className="studio-actions"><button type="button" disabled={busy || loading} onClick={() => decide(row, 'approve')}>{t[13]}<span className="sr-only"> — <bdi>{row.name}</bdi></span></button></div>}
      {(pending || approved) && <details className="review-rejection">
        <summary>{pending ? t[14] : t[15]}<span className="sr-only"> — <bdi>{row.name}</bdi></span><span className="review-rejection-icon" aria-hidden="true">+</span></summary>
        <div className="review-rejection-fields">
          <label>{t[16]}<textarea maxLength={1000} value={reasons[row.id] || ''} onChange={e => setReasons({ ...reasons, [row.id]: e.target.value })} /></label>
          <button className="action-destructive" type="button" disabled={busy || loading || !(reasons[row.id] || '').trim()} onClick={() => decide(row, pending ? 'reject' : 'suspend')}>{pending ? t[14] : t[15]}<span className="sr-only"> — <bdi>{row.name}</bdi></span></button>
        </div>
      </details>}
      {notice?.itemId === row.id && <p className={`studio-message studio-message--${studioAdminNoticeTone(notice)}`} role="status">{notice.uncertain ? t[24] : t[notice.key]}</p>}
    </article>;
  }

  const pendingRows = rows.filter(row => row.status === 'pending');
  const visible = filter ? rows.filter(row => row.status === filter) : rows;
  const pendingSlice = { ...pageSlice(pendingRows, pendingPage), total: pendingRows.length };
  const allSlice = { ...pageSlice(visible, allPage), total: visible.length };
  const reload = <button type="button" className="action-secondary" disabled={busy || loading} onClick={() => { void load(); }}>{pt[28]}</button>;

  return <>
    <section className="studio-panel" id="admin-studios">
      <h2>{t[0]}</h2>
      <p>{t[1]}</p>
      {reload}
      {loadError && <p className="studio-message studio-message--error" role="status">{t[24]} {loadError === '__timeout__' ? listLoading[lang] : loadError}</p>}
      {loading && !loadError && <p className="studio-list-loading" role="status"><span aria-hidden="true" />{pt[12]}</p>}
    </section>
    <section className="studio-panel">
      <h2>{t[2]}</h2>
      {!loadError && !loading && !pendingRows.length && <p className="studio-empty">{t[3]}</p>}
      {!loadError && pendingSlice.items.map(card)}
      <Pagination slice={pendingSlice} label={t[25]} onPage={setPendingPage} />
    </section>
    <section className="studio-panel">
      <h2>{t[4]}</h2>
      <label>{t[6]}<select value={filter} onChange={e => { setFilter(e.target.value); setAllPage(1); }}>
        <option value="">{t[7]}</option>
        {Object.entries(STATUS_KEYS).map(([value, key]) => <option key={value} value={value}>{t[key]}</option>)}
      </select></label>
      {!loadError && !loading && !visible.length && <p className="studio-empty">{t[5]}</p>}
      {!loadError && allSlice.items.map(card)}
      <Pagination slice={allSlice} label={t[26]} onPage={setAllPage} />
    </section>
  </>;
}
