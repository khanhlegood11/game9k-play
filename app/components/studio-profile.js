'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createStudioLoadScope } from '../../lib/studio-load-scope';
import { canEditStudioProfile, needsStudioReviewSubmission, normalizeStudioProfileInput } from '../../lib/studio-profile-input';
import { studioProfileNoticeTone } from '../../lib/notice-tone';
import texts from '../../data/studio-profile-translations.json';
import listLoading from '../../data/list-loading-translations.json';
import StudioHistory from './studio-history';

// Only public-safe profile columns are read outside the admin panel.
const PROFILE_COLUMNS = 'id,name,description,website,status,rejection_reason,submitted_at,reviewed_at,updated_at';
const statusKeys = { draft: 8, pending: 9, approved: 10, rejected: 11, suspended: 12 };

export function studioStatusLabel(t, status) {
  return t[statusKeys[status]] || status;
}

export default function StudioProfile({ client, user, submissions, lang, onProfileSaved }) {
  const t = texts[lang];
  const descriptionHintId = useId(), errorHintId = useId();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', website: '' });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(false), sequence = useRef(0), read = useRef(null), write = useRef(null), locked = useRef(false);
  const formRef = useRef(null);

  async function load() {
    const generation = ++sequence.current;
    read.current?.cancel();
    const scope = createStudioLoadScope(); read.current = scope;
    setLoading(true); setLoadError(null);
    try {
      const { data, error } = await scope.wait(() => client.from('game9k_studios')
        .select(PROFILE_COLUMNS).eq('user_id', user.id).maybeSingle().abortSignal(scope.signal));
      if (!live.current || generation !== sequence.current) return;
      if (error) { setLoadError(error.message || 'Unavailable'); return; }
      setProfile(data || null);
      if (data) setForm({ name: data.name || '', description: data.description || '', website: data.website || '' });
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
  // Put the cursor on the field the message is about, matching the game form.
  useEffect(() => { if (notice?.invalidField) formRef.current?.elements.namedItem(notice.invalidField)?.focus(); }, [notice]);

  // Local gates only suppress duplicate clicks and stale results; the server
  // RPCs decide authorization and validation.
  async function run(operation) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setNotice(null);
    const scope = createStudioLoadScope(); write.current = scope;
    try {
      const result = await scope.wait(() => operation(scope.signal));
      if (!live.current || write.current !== scope) return;
      // A failed response cannot prove whether the write reached the server.
      if (result?.error) { setNotice({ uncertain: true }); return; }
      setNotice({ key: operation.key });
    } catch {
      if (live.current && write.current === scope) setNotice({ uncertain: true });
    } finally {
      scope.finish(); if (write.current === scope) write.current = null; locked.current = false;
      if (live.current) setBusy(false);
    }
    // The follow-up read reflects server state; it never repeats the write.
    if (live.current) await load();
    // The submitter gate lives in the parent, so it has to relearn the status.
    if (live.current) onProfileSaved?.();
  }

  function start(operation) {
    if (!normalizeProfile()) return;
    void run(operation.action);
  }
  // Validation returns the trimmed payload or shows the field message.
  function normalizeProfile() {
    const checked = normalizeStudioProfileInput(form);
    if (checked.error) { setNotice({ error: true, invalidField: checked.error }); return null; }
    return checked.value;
  }
  function submitNew(event) {
    event.preventDefault();
    const value = normalizeProfile(); if (!value) return;
    start({ action: signal => client.rpc('game9k_create_studio', { p_name: value.name, p_description: value.description, p_website: value.website }).abortSignal(signal), key: 20 });
  }
  function saveEdit(event) {
    event.preventDefault();
    const value = normalizeProfile(); if (!value) return;
    start({ action: signal => client.rpc('game9k_update_studio', { p_name: value.name, p_description: value.description, p_website: value.website }).abortSignal(signal), key: 21 });
  }
  function submitForReview() {
    if (!profile || !needsStudioReviewSubmission(profile.status)) return;
    // The review submission posts the saved profile, not the unsaved draft.
    setNotice(null); setBusy(true); const scope = createStudioLoadScope(); write.current = scope; locked.current = true;
    void (async () => {
      try {
        const result = await scope.wait(() => client.rpc('game9k_submit_studio_review').abortSignal(scope.signal));
        if (!live.current || write.current !== scope) return;
        if (result?.error) { setNotice({ uncertain: true }); return; }
        setNotice({ key: 22 });
      } catch {
        if (live.current && write.current === scope) setNotice({ uncertain: true });
      } finally {
        scope.finish(); if (write.current === scope) write.current = null; locked.current = false;
        if (live.current) setBusy(false);
      }
      if (live.current) await load();
      if (live.current) onProfileSaved?.();
    })();
  }

  const fieldError = notice?.invalidField === 'name' ? t[24] : notice?.invalidField === 'description' ? t[25] : notice?.invalidField === 'website' ? t[26] : null;
  const editable = profile ? canEditStudioProfile(profile.status) : false;
  const inputs = <>
    <label><span>{t[4]}<span className="required-mark" aria-hidden="true"> *</span></span><input required name="name" maxLength={100} value={form.name} aria-invalid={notice?.invalidField === 'name' || undefined} aria-describedby={notice?.invalidField === 'name' ? errorHintId : undefined} onChange={e => { setForm({ ...form, name: e.target.value }); if (notice?.invalidField === 'name') setNotice(null); }} /></label>
    <label><span>{t[6]}</span><input name="website" type="url" dir="ltr" spellCheck={false} maxLength={2048} value={form.website} aria-invalid={notice?.invalidField === 'website' || undefined} aria-describedby={notice?.invalidField === 'website' ? errorHintId : undefined} onChange={e => { setForm({ ...form, website: e.target.value }); if (notice?.invalidField === 'website') setNotice(null); }} /></label>
    <label className="studio-form-wide"><span>{t[5]}</span><textarea name="description" maxLength={1000} value={form.description} aria-invalid={notice?.invalidField === 'description' || undefined} aria-describedby={notice?.invalidField === 'description' ? descriptionHintId : undefined} onChange={e => { setForm({ ...form, description: e.target.value }); if (notice?.invalidField === 'description') setNotice(null); }} /><small className="field-counter" id={descriptionHintId}>{(new Intl.NumberFormat(lang)).format(form.description.length)} / {(new Intl.NumberFormat(lang)).format(1000)}</small></label>
  </>;

  const noticeText = notice ? (notice.uncertain ? t[27] : fieldError || (typeof notice.key === 'number' ? t[notice.key] : null)) : null;
  const feedback = notice && <p className={`studio-message studio-message--${studioProfileNoticeTone(notice)}`} role="status" id={errorHintId}>
    {noticeText}
  </p>;

  return <section className="studio-panel studio-profile" id="studio-profile">
    <h2>{t[0]}</h2>
    <p>{t[1]}</p>
    {loading && <p className="studio-list-loading" role="status"><span aria-hidden="true" />{t[12]}</p>}
    {!loading && loadError && <p className="studio-message studio-message--error" role="status">{t[13]} {loadError === '__timeout__' ? listLoading[lang] : loadError} <button type="button" className="action-secondary" disabled={busy} onClick={() => { void load(); }}>{t[28]}</button></p>}
    {!loading && !loadError && !profile && <form className="studio-form" onSubmit={submitNew} ref={formRef} noValidate>
      <p className="studio-form-wide form-guidance">{t[3]}</p>
      {inputs}
      <button type="submit" disabled={busy}>{t[7]}</button>
      {feedback}
    </form>}
    {!loading && !loadError && profile && <>
      <p className="studio-profile-status">{t[10]} <span className="status-label" data-status={profile.status}>{studioStatusLabel(t, profile.status)}</span></p>
      <p className="form-guidance">{[t[11], t[15], t[16], t[17], t[18]][statusKeys[profile.status] - 8]}</p>
      {profile.rejection_reason && <div className="review-reason"><strong>{t[14]}</strong><p dir="auto">{profile.rejection_reason}</p></div>}
      {editable
        ? <form className="studio-form" onSubmit={saveEdit} ref={formRef} noValidate>
          {inputs}
          <button type="submit" disabled={busy}>{t[8]}</button>
          {needsStudioReviewSubmission(profile.status) && <button type="button" className="action-secondary" disabled={busy} onClick={submitForReview}>{t[9]}</button>}
          {feedback}
        </form>
        : <dl className="studio-profile-readonly"><dt>{t[4]}</dt><dd><bdi>{profile.name}</bdi></dd>{profile.description && <><dt>{t[5]}</dt><dd dir="auto">{profile.description}</dd></>}{profile.website && <><dt>{t[31]}</dt><dd><bdi>{profile.website}</bdi></dd></>}</dl>}
      <p className="form-guidance">{t[30]} {new Intl.NumberFormat(lang).format(submissions.length)}</p>
      <StudioHistory client={client} lang={lang} studioId={profile.id} />
    </>}
    <a className="studio-jump-link" href="/studios/">{t[23]} <span aria-hidden="true">→</span></a>
  </section>;
}
