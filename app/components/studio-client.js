'use client';
import { useEffect, useState } from 'react';
import { supabase as client } from './supabase-client';
import { beginGoogleSignIn } from '../../lib/google-auth';
import groups from '../../data/categories.json';
import catalogTranslations from '../../data/translations.json';
import { pageSlice, prLabel, fetchAllPages } from '../../lib/studio-pagination';
import './studio.css';
import { useLanguage } from './language';
import accountTranslations from '../../data/account-translations.json';
import studioTranslations from '../../data/studio-translations.json';
import fundingTranslations from '../../data/funding-translations.json';

const statusLabels = {pending:'Chờ duyệt', rejected:'Đã từ chối', pr_creating:'Đang tạo PR', pr_open:'PR đang mở', pr_closed:'PR đã đóng', pr_merged:'PR đã merge'};
const categoryKeys = [...new Set(groups.flatMap(g => g.keys))];

function PaginatedList({ items, empty, label, children, studioText, paginationLabel }) {
  const [page, setPage] = useState(1);
  const result = pageSlice(items, page);
  if (!items.length) return <p>{empty}</p>;
  return <>{result.items.map(children)}{result.pages > 1 && <nav className="studio-pagination" aria-label={paginationLabel || (studioText ? studioText[30] : `Phân trang ${label}`)}><button type="button" disabled={result.current === 1} onClick={() => setPage(result.current - 1)}>{studioText ? studioText[26] : "Trước"}</button><span aria-live="polite">{studioText ? studioText[28] : "Trang"} {result.current} / {result.pages} · {items.length} {studioText ? studioText[29] : "mục"}</span><button type="button" disabled={result.current === result.pages} onClick={() => setPage(result.current + 1)}>{studioText ? studioText[27] : "Sau"}</button></nav>}</>;
}

export default function StudioClient({ mode }) {
  const { lang } = useLanguage();
  const accountText = accountTranslations[lang];
  const st = studioTranslations[lang];
  const ft = fundingTranslations[lang];
  const [fundingMessage, setFundingMessage] = useState(null);
  const categoryLabel = key => { const group = groups.find(g => g.keys.includes(key)); return group ? catalogTranslations[lang][13][group.index] : key; };
  const [studioMessage, setStudioMessage] = useState(null);
  const [authMessage, setAuthMessage] = useState(null);
  const [user, setUser] = useState(null), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [message, setMessage] = useState(''), [items, setItems] = useState([]), [isAdmin, setIsAdmin] = useState(false);
  const [form, setForm] = useState({studio_name:'', titolo:'', url:'', img:'', desc:'', categoria:'puzzle'});
  const [round, setRound] = useState({studio_name:'', game_title:'', version:'', description:'', status:'draft'});
  const [reasons, setReasons] = useState({}), [interest, setInterest] = useState({}), [contacts, setContacts] = useState({}), [registrations, setRegistrations] = useState([]), [approvalNotes, setApprovalNotes] = useState({});
  const [busy, setBusy] = useState(false), [prHeads, setPrHeads] = useState({});
  async function load(u) {
    if (!client) return;
    let admin = false;
    if (u) { const result = await client.rpc('game9k_is_admin'); admin = result.data === true; }
    setIsAdmin(admin);
    if (mode === 'funding') {
      const {data,error} = await fetchAllPages((start,end) => client.from('game9k_funding_rounds').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end));
      if (error) setFundingMessage({ key: 26, detail: error.message }); else setItems(data || []);
      if (admin) { const result = await fetchAllPages((start,end) => client.from('game9k_funding_interest').select('id,round_id,contact,message,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end)); if (result.error) setFundingMessage({ key: 27, detail: result.error.message }); else setRegistrations(result.data || []); } else setRegistrations([]);
    } else if (u && mode !== 'account' && (mode !== 'admin' || admin)) {
      const {data,error} = await fetchAllPages((start,end) => client.from('game9k_submissions').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end));
      if (error) { if (mode === 'studio') setStudioMessage({ loadError: error.message }); else setMessage('Không tải được hồ sơ: ' + error.message); } else { if (mode === 'studio') setStudioMessage(prev => prev?.loadError ? null : prev); setItems(data || []); }
    } else setItems([]);
  }
  useEffect(() => {
    if (!client) return;
    // OAuth providers can redirect back with an error rather than returning it to the initial call.
    const current = new URL(window.location.href);
    const hash = new URLSearchParams(current.hash.replace(/^#/, ''));
    const oauthError = current.searchParams.get('error_description') || hash.get('error_description');
    if (oauthError) {
      setAuthMessage({ key: 13, detail: oauthError });
      current.searchParams.delete('error'); current.searchParams.delete('error_code'); current.searchParams.delete('error_description');
      current.hash = ''; window.history.replaceState(null, '', current.pathname + current.search);
    }
    client.auth.getSession().then(({data}) => { setUser(data.session?.user || null); load(data.session?.user || null); });
    const {data} = client.auth.onAuthStateChange((_event, session) => { const next = session?.user || null; setUser(next); setTimeout(() => load(next), 0); });
    return () => data.subscription.unsubscribe();
  }, [mode]);
  async function auth(action) {
    setBusy(true); setMessage(''); setAuthMessage(null);
    const {error,data} = action === 'signup' ? await client.auth.signUp({email,password}) : await client.auth.signInWithPassword({email,password});
    setAuthMessage(error ? { detail: error.message } : { key: action === 'signup' && !data.session ? 15 : 16 }); setBusy(false);
  }
  async function googleAuth() {
    setBusy(true); setMessage(''); setAuthMessage(null);
    try { await beginGoogleSignIn(client, window.location.origin, mode); }
    catch (error) { setAuthMessage({ key: 13, detail: error.message || null, fallback: 14 }); }
    finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMessage(''); setStudioMessage(null);
    const {error} = await client.from('game9k_submissions').insert({...form, studio_user_id:user.id});
    setStudioMessage(error ? { error: error.message } : { success: true });
    if (!error) { setForm({studio_name:'',titolo:'',url:'',img:'',desc:'',categoria:'puzzle'}); await load(user); } setBusy(false);
  }
  async function reject(id) {
    setBusy(true); const {error} = await client.rpc('game9k_reject_submission',{submission_id:id,reason:reasons[id] || ''});
    setMessage(error ? 'Không thể từ chối: ' + error.message : 'Đã từ chối và lưu lý do.'); if (!error) await load(user); setBusy(false);
  }
  async function createPR(id) {
    setBusy(true); setMessage('');
    try {
      const {data} = await client.auth.getSession();
      if (!data.session?.access_token) throw new Error('Bạn cần đăng nhập lại.');
      const response = await fetch('/api/admin/create-pr/', {method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${data.session.access_token}`}, body:JSON.stringify({id})});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể tạo PR.');
      setMessage('Đã tạo hoặc đồng bộ PR; chỉ merge PR sau khi kiểm tra mới xuất bản game.');
    } catch (error) { setMessage(error.message || 'Không thể tạo PR.'); }
    finally { await load(user); setBusy(false); }
  }
  async function managePR(item, action) {
    const reason = (reasons[item.id] || '').trim(), sha = prHeads[item.id];
    if (action === 'close' && (!reason || !window.confirm(`Đóng PR cho ${item.titolo}? Lý do sẽ hiển thị cho studio.`))) return;
    if (action === 'merge' && (!sha || !window.confirm(`Merge PR cho ${item.titolo} vào main? Hành động này xuất bản game sau khi triển khai. Chỉ tiếp tục nếu đã kiểm tra PR và bản dịch trên GitHub.`))) return;
    setBusy(true); setMessage('');
    try {
      const {data} = await client.auth.getSession();
      if (!data.session?.access_token) throw new Error('Bạn cần đăng nhập lại.');
      const response = await fetch('/api/admin/manage-pr/', {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({id:item.id,action,reason,sha,note:approvalNotes[item.id] || ''})});
      const result = await response.json();
      if (!response.ok) { setPrHeads(prev=>({...prev,[item.id]:null})); throw new Error(result.error || 'Không thể xử lý PR.'); }
      setPrHeads(prev=>({...prev,[item.id]:result.status === 'pr_open' ? result.sha : null}));
      setMessage(action === 'sync' ? 'Đã cập nhật trạng thái PR từ GitHub.' : result.status === 'pr_merged' ? 'PR đã được merge trên GitHub. Game sẽ xuất bản sau khi triển khai.' : result.status === 'pr_closed' ? 'PR đã đóng trên GitHub.' : 'PR vẫn đang mở; hãy kiểm tra trên GitHub.');
    } catch (error) { setMessage(error.message || 'Không thể xử lý PR.'); }
    finally { await load(user); setBusy(false); }
  }
  async function addRound(e) {
    e.preventDefault(); setBusy(true); setFundingMessage(null); const {error} = await client.from('game9k_funding_rounds').insert(round);
    setFundingMessage(error ? { key: 28, detail: error.message } : { key: 29 }); if (!error) { setRound({studio_name:'',game_title:'',version:'',description:'',status:'draft'}); await load(user); } setBusy(false);
  }
  async function register(id) {
    setBusy(true); setFundingMessage(null); const {error} = await client.from('game9k_funding_interest').insert({round_id:id,user_id:user.id,contact:(contacts[id] || '').trim(),message:interest[id] || ''});
    setFundingMessage(error ? { key: 30, detail: error.message } : { key: 31 }); setBusy(false);
  }
  if (!client) return <div className="studio-alert" role="status">{accountText[12]}</div>;
  return <>
    <section className="studio-panel"><h2>{accountText[2]}</h2>{user ? <div className="studio-account"><span>{accountText[3]} {user.email}</span><button type="button" onClick={() => client.auth.signOut()}>{accountText[4]}</button></div> : <><p>{accountText[5]}</p><button type="button" disabled={busy} onClick={googleAuth}>{accountText[6]}</button><p>{accountText[7]}</p><div className="studio-auth"><label>{accountText[8]}<input type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label><label>{accountText[9]}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} /></label><button type="button" disabled={busy || !email || !password} onClick={()=>auth('login')}>{accountText[10]}</button><button type="button" disabled={busy || !email || !password} onClick={()=>auth('signup')}>{accountText[11]}</button></div></>}</section>
    {authMessage && <p className="studio-alert" role="status">{authMessage.key != null && accountText[authMessage.key]} {authMessage.detail || (authMessage.fallback != null ? accountText[authMessage.fallback] : '')}</p>}
    {message && <p className="studio-alert" role="status">{message}</p>}
    {fundingMessage && <p className="studio-alert" role="status">{ft[fundingMessage.key]} {fundingMessage.detail}</p>}
    {studioMessage && <p className="studio-alert" role="status">{studioMessage.loadError ? `${st[31]} ${studioMessage.loadError}` : studioMessage.error ? `${st[18]} ${studioMessage.error}` : st[19]}</p>}
    {mode === 'studio' && user && <><section className="studio-panel"><h2>{st[2]}</h2><p>{st[3]}</p><form onSubmit={submit} className="studio-form">{[['studio_name',st[4],'text'],['titolo',st[5],'text'],['url',st[6],'url'],['img',st[7],'url']].map(([k,label,type])=><label key={k}>{label}<input required type={type} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} maxLength={k==='studio_name'?100:k==='titolo'?120:2048} /></label>)}<label>{st[8]}<select value={form.categoria} onChange={e=>setForm({...form,categoria:e.target.value})}>{categoryKeys.map(k=><option key={k} value={k}>{categoryLabel(k)}</option>)}</select></label><label>{st[9]}<textarea required maxLength={3000} value={form.desc} onChange={e=>setForm({...form,desc:e.target.value})} /></label><button disabled={busy}>{st[10]}</button></form></section><section className="studio-panel"><h2>{st[11]}</h2><PaginatedList items={items} empty={st[12]} label="hồ sơ" studioText={st}>{i=><article className="studio-card" key={i.id}><h3>{i.titolo} · {i.studio_name}</h3><p>{i.desc}</p><p>{st[13]} {categoryLabel(i.categoria)} · {st[14]} {({pending:st[20],rejected:st[21],pr_creating:st[22],pr_open:st[23],pr_closed:st[24],pr_merged:st[25]})[i.status] || i.status}</p><p><a href={i.url} target="_blank" rel="noreferrer">{st[15]}</a> · <a href={i.img} target="_blank" rel="noreferrer">{st[16]}</a></p>{i.rejection_reason && <p>{st[17]} {i.rejection_reason}</p>}{i.pr_url && <a href={i.pr_url} target="_blank" rel="noreferrer">{prLabel(i.pr_url)}</a>}</article>}</PaginatedList></section></>}
    {mode === 'admin' && user && (isAdmin ? <><section className="studio-panel"><h2>Hàng chờ duyệt</h2><p>Game chưa xuất bản khi gửi hồ sơ. Chỉ merge PR sau khi kiểm tra quyền phân phối, nội dung và bản dịch mới đưa game vào catalog.</p><PaginatedList items={items.filter(i=>!i.pr_url)} empty="Chưa có hồ sơ chờ." label="hàng chờ">{i=><article className="studio-card" key={i.id}><h3>{i.titolo} · {i.studio_name}</h3><p>{i.desc}</p><p>Thể loại: {i.categoria} · Trạng thái: {i.status}</p><p><a href={i.url} target="_blank" rel="noreferrer">Kiểm tra game ↗</a> · <a href={i.img} target="_blank" rel="noreferrer">Kiểm tra ảnh ↗</a></p>{i.status==='pending' && <><label>Lý do từ chối<textarea maxLength={1000} value={reasons[i.id] || ''} onChange={e=>setReasons({...reasons,[i.id]:e.target.value})} /></label><div className="studio-actions"><button disabled={busy || !(reasons[i.id] || '').trim()} type="button" onClick={()=>reject(i.id)}>Từ chối có lý do</button><button disabled={busy} type="button" onClick={()=>createPR(i.id)}>Tạo PR duyệt xuất bản</button></div></>}{i.status==='pr_creating' && <button disabled={busy} type="button" onClick={()=>createPR(i.id)}>Thử lại tạo / đồng bộ PR</button>}{i.pr_url && <p><a href={i.pr_url} target="_blank" rel="noreferrer">{prLabel(i.pr_url)} ↗</a></p>}{i.rejection_reason && <p>Lý do: {i.rejection_reason}</p>}</article>}</PaginatedList></section><section className="studio-panel"><h2>Danh sách PR đã tạo</h2><p>Chỉ hiển thị PR gắn với hồ sơ Studio. Nhấn cập nhật, sau đó xem PR trên GitHub, kiểm tra nội dung, quyền phân phối và bản dịch trước khi quyết định. Trạng thái không tự cập nhật nếu thay đổi trên GitHub.</p><PaginatedList items={items.filter(i=>i.pr_url)} empty="Chưa có PR." label="PR">{i=><article className="studio-card" key={i.id}><h3>{i.titolo} · {i.studio_name}</h3><p>{i.desc}</p><p>Thể loại: {i.categoria} · Trạng thái: {statusLabels[i.status] || i.status}</p><p><a href={i.url} target="_blank" rel="noreferrer">Kiểm tra game ↗</a> · <a href={i.img} target="_blank" rel="noreferrer">Kiểm tra ảnh ↗</a></p><p><a href={i.pr_url} target="_blank" rel="noreferrer">{prLabel(i.pr_url)} trên GitHub ↗</a></p>{i.rejection_reason && <p>Lý do: {i.rejection_reason}</p>}<div className="studio-actions"><button type="button" disabled={busy} onClick={()=>managePR(i,'sync')}>Cập nhật trạng thái PR</button></div>{i.status==='pr_open' && <><p>{prHeads[i.id] ? `Commit đang duyệt: ${prHeads[i.id]}` : 'Cập nhật trạng thái và kiểm tra commit trên GitHub trước khi merge.'}</p><label>Lý do từ chối PR<textarea maxLength={1000} value={reasons[i.id] || ''} onChange={e=>setReasons({...reasons,[i.id]:e.target.value})} /></label><label>Ghi chú duyệt PR (không bắt buộc)<textarea maxLength={1000} value={approvalNotes[i.id] || ''} onChange={e=>setApprovalNotes({...approvalNotes,[i.id]:e.target.value})} /></label><p>Lý do, ghi chú và ID admin sẽ được đăng công khai trong PR GitHub.</p><div className="studio-actions"><button type="button" disabled={busy || !(reasons[i.id] || '').trim()} onClick={()=>managePR(i,'close')}>Từ chối PR</button><button type="button" disabled={busy || !prHeads[i.id]} onClick={()=>managePR(i,'merge')}>Đồng ý Merge PR</button></div></>}</article>}</PaginatedList></section></> : <div className="studio-alert">Tài khoản này không có quyền admin.</div>)}
    {mode === 'funding' && <><section className="studio-panel"><h2>{ft[2]}</h2><p>{ft[3]}</p><PaginatedList items={items} empty={ft[4]} label="đợt gọi vốn" studioText={st} paginationLabel={ft[32]}>{i=><article className="studio-card" key={i.id}><h3>{i.game_title} · {i.version}</h3><p>Studio: {i.studio_name} · {i.status === 'open' ? ft[5] : i.status === 'draft' ? ft[6] : ft[7]}</p><p>{i.description}</p>{i.status==='open' && (user ? <><label>{ft[8]}<input type="email" required maxLength={254} value={contacts[i.id] || ''} onChange={e=>setContacts({...contacts,[i.id]:e.target.value})} /></label><p>{ft[9]}</p><label>{ft[10]}<textarea maxLength={1000} value={interest[i.id] || ''} onChange={e=>setInterest({...interest,[i.id]:e.target.value})} /></label><button disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacts[i.id] || '')} type="button" onClick={()=>register(i.id)}>{ft[11]}</button></> : <p>{ft[12]}</p>)}</article>}</PaginatedList></section>{isAdmin && <section className="studio-panel"><h2>{ft[13]}</h2><form className="studio-form" onSubmit={addRound}>{[['studio_name',ft[14]],['game_title',ft[15]],['version',ft[16]]].map(([k,label])=><label key={k}>{label}<input required maxLength={120} value={round[k]} onChange={e=>setRound({...round,[k]:e.target.value})} /></label>)}<label>{ft[17]}<textarea required maxLength={3000} value={round.description} onChange={e=>setRound({...round,description:e.target.value})} /></label><label>{ft[18]}<select value={round.status} onChange={e=>setRound({...round,status:e.target.value})}><option value="draft">{ft[19]}</option><option value="open">{ft[20]}</option><option value="closed">{ft[21]}</option></select></label><button disabled={busy}>{ft[22]}</button></form></section>}{isAdmin && <section className="studio-panel"><h2>{ft[11]}</h2><PaginatedList items={registrations} empty={ft[23]} label="đăng ký quan tâm" studioText={st} paginationLabel={ft[33]}>{r=><article className="studio-card" key={r.id}><h3>{items.find(i=>i.id===r.round_id)?.game_title || ft[24]} · {items.find(i=>i.id===r.round_id)?.version}</h3><p>{ft[25]} {r.contact}</p><p>{r.message}</p></article>}</PaginatedList></section>}</>}
  </>;
}
