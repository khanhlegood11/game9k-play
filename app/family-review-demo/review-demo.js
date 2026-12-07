'use client';
import { useEffect, useReducer, useRef, useState } from 'react';
import SiteHeader from '../components/site-header';
import { useLanguage } from '../components/language';
import translations from '../../data/family-review-demo-translations.json';
import { initialReviewDemoState, reviewDemoReducer, validReviewNote, SAMPLE_GAMES } from '../../lib/family-review-demo-state';
import '../family-demo/family-demo.css';
import './review-demo.css';

// All decisions and history are fictional React state, not an admin client.
export default function FamilyReviewDemo(){
 const {lang}=useLanguage(),t=translations[lang];
 const [state,dispatch]=useReducer(reviewDemoReducer,initialReviewDemoState);
 const [game,setGame]=useState(SAMPLE_GAMES[0]),[choice,setChoice]=useState('approve'),[note,setNote]=useState(''),[prompt,setPrompt]=useState(null),[page,setPage]=useState(0);
 const previewHeading=useRef(null),previewButton=useRef(null),hadPrompt=useRef(false);
 useEffect(()=>{if(prompt){hadPrompt.current=true;previewHeading.current?.focus()}else if(hadPrompt.current){hadPrompt.current=false;previewButton.current?.focus()}},[prompt]);
 const review=state.reviews[game],current=review?.catalogEpoch===state.catalogEpoch;
 const status=current?(review.approved?t[12]:t[13]):t[9];
 const items=state.history.filter(item=>item.game===game),pages=Math.max(1,Math.ceil(items.length/8)),visible=items.slice(page*8,page*8+8);
 const startPreview=()=>{if(!validReviewNote(note))return;dispatch({type:'clear-message'});setPrompt({game,approved:choice==='approve',note,catalogEpoch:state.catalogEpoch,intent:state.intent[game]})};
 const confirm=()=>{if(!prompt)return;dispatch({type:'decide',...prompt,confirmed:true});setPrompt(null);setPage(0)};
 const message=state.message==='saved'?t[21]:state.message==='stale'?t[20]:state.message==='catalogChanged'?t[7]:'';
 const gameName=id=>`${t[4]} ${id}`;
 return <main className="family-demo review-demo">
  <SiteHeader />
  <div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div>
  <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[2]}</h1><p>{t[3]}</p></div></header>
  <div className="review-demo-grid">
   <div className="review-demo-primary">
    <section className="family-demo-card review-demo-form"><h2>{t[8]}</h2>
     <label htmlFor="sample-review-game">{t[4]}</label><select id="sample-review-game" value={game} disabled={!!prompt} onChange={e=>{setGame(e.target.value);setPage(0);dispatch({type:'clear-message'})}}>{SAMPLE_GAMES.map(id=><option key={id} value={id}>{gameName(id)}</option>)}</select>
     <p className="review-demo-status"><strong>{status}</strong> · {t[5]} <bdi>{state.catalogEpoch}</bdi></p>
     <fieldset disabled={!!prompt}><legend>{t[8]}</legend><label><input type="radio" name="sample-review-decision" checked={choice==='approve'} onChange={()=>setChoice('approve')} />{t[10]}</label><label><input type="radio" name="sample-review-decision" checked={choice==='reject'} onChange={()=>setChoice('reject')} />{t[11]}</label></fieldset>
     <label htmlFor="sample-review-note">{t[14]}</label><p id="sample-review-note-hint">{t[15]}</p><textarea id="sample-review-note" value={note} disabled={!!prompt} maxLength={1000} rows={4} aria-describedby="sample-review-note-hint" onChange={e=>{setNote(e.target.value);dispatch({type:'clear-message'})}} />
     {!prompt?<button ref={previewButton} type="button" className="family-demo-action" disabled={!validReviewNote(note)} onClick={startPreview}>{t[16]}</button>:<div className="review-demo-confirm"><h3 ref={previewHeading} tabIndex={-1}>{t[17]}</h3><p><strong>{gameName(prompt.game)}</strong> · {prompt.approved?t[10]:t[11]}</p><p>{t[5]} <bdi>{prompt.catalogEpoch}</bdi></p><p><strong>{t[14]}:</strong> <bdi>{prompt.note}</bdi></p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={confirm}>{t[18]}</button><button type="button" className="family-demo-secondary" onClick={()=>setPrompt(null)}>{t[19]}</button></div></div>}
     <p className="review-demo-feedback" role="status" aria-live="polite">{message}</p>
    </section>
    <section className="family-demo-card review-demo-history"><h2>{t[22]} · {gameName(game)}</h2>{visible.length===0?<p>{t[23]}</p>:<ol>{visible.map(item=><li key={item.id}><div><strong>{item.approved?t[12]:t[13]}</strong><span>{item.catalogEpoch===state.catalogEpoch?t[28]:t[29]} · {t[5]} <bdi>{item.catalogEpoch}</bdi></span></div><p><bdi>{item.note}</bdi></p></li>)}</ol>}
     <nav aria-label={t[22]} className="review-demo-pagination"><button type="button" className="family-demo-secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>{t[24]}</button><span aria-live="polite">{t[26]} <bdi>{page+1}</bdi> / <bdi>{pages}</bdi></span><button type="button" className="family-demo-secondary" disabled={page>=pages-1} onClick={()=>setPage(p=>p+1)}>{t[25]}</button></nav>
    </section>
   </div>
   <aside className="family-demo-card review-demo-aside"><h2>{t[5]} <bdi>{state.catalogEpoch}</bdi></h2><p>{t[7]}</p><button type="button" className="family-demo-secondary" onClick={()=>{dispatch({type:'catalog-change'});setPage(0)}}>{t[6]}</button><p>{t[27]}</p></aside>
  </div>
 </main>;
}
