'use client';
import {useEffect,useReducer,useRef,useState} from 'react';
import SiteHeader from '../components/site-header';
import GuardedDemo from './guarded-demo';
import {useLanguage} from '../components/language';
import translations from '../../data/family-catalog-demo-translations.json';
import {availableGames,catalogDemoReducer,initialCatalogDemoState} from '../../lib/family-catalog-demo-state';
import '../family-demo/family-demo.css';
import './catalog-demo.css';

// One isolated in-memory mock, with no account, content or backend connection.
export default function FamilyCatalogDemo(){
 const {lang}=useLanguage(),t=translations[lang];
 const [state,dispatch]=useReducer(catalogDemoReducer,initialCatalogDemoState);
 const [page,setPage]=useState(0),[prompt,setPrompt]=useState(null);
 const promptHeading=useRef(null),listHeading=useRef(null),selectedHeading=useRef(null),opener=useRef(null),hadPrompt=useRef(false);
 const available=availableGames(state),pageCount=Math.max(1,Math.ceil(available.length/8)),items=available.slice(page*8,page*8+8);
 useEffect(()=>{if(prompt){hadPrompt.current=prompt.kind;promptHeading.current?.focus()}else if(hadPrompt.current){const previous=hadPrompt.current;hadPrompt.current=false;if(opener.current?.isConnected&&!opener.current.disabled)opener.current.focus();else (previous==='remove'?selectedHeading.current:listHeading.current)?.focus()}},[prompt]);
 const name=id=>`${t[3]} ${id}`;
 const message=state.message==='sent'?t[11]:state.message==='already'?t[12]:state.message==='stale'?t[13]:state.message==='changed'?t[23]:state.message==='removed'?t[27]:state.message==='missing'?t[28]:'';
 return <main className="family-demo catalog-demo">
  <SiteHeader />
  <div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div>
  <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[0]}</h1><p>{t[2]}</p></div></header>
  <div className="catalog-demo-grid"><div className="catalog-demo-main">
   <section className="family-demo-card"><h2 ref={listHeading} tabIndex={-1}>{t[4]}</h2>
    <ul className="catalog-demo-list">{items.map(id=><li key={id}><div><strong><bdi>{name(id)}</bdi></strong><p>{t[5]}</p></div><button type="button" className="family-demo-secondary" disabled={!!prompt} aria-label={`${t[6]}: ${name(id)}`} onClick={e=>{opener.current=e.currentTarget;dispatch({type:'clear-message'});setPrompt({kind:'confirm',game:id,revision:state.revision})}}>{t[6]}</button></li>)}</ul>
    <nav className="catalog-demo-pagination" aria-label={t[4]}><button type="button" className="family-demo-secondary" disabled={page===0||!!prompt} onClick={()=>setPage(p=>p-1)}>{t[18]}</button><span aria-live="polite">{t[20]} <bdi>{page+1}</bdi> / <bdi>{pageCount}</bdi></span><button type="button" className="family-demo-secondary" disabled={page>=pageCount-1||!!prompt} onClick={()=>setPage(p=>p+1)}>{t[19]}</button></nav>
    {prompt&&<div className="catalog-demo-confirm"><h3 tabIndex={-1} ref={promptHeading}>{prompt.kind==='remove'?t[25]:t[7]}</h3><p>{prompt.kind==='remove'?t[26]:t[8]}</p><p><strong><bdi>{name(prompt.game)}</bdi></strong></p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={()=>{dispatch({type:prompt.kind,...prompt,confirmed:true});setPrompt(null)}}>{t[9]}</button><button type="button" className="family-demo-secondary" onClick={()=>setPrompt(null)}>{t[10]}</button></div></div>}
    <p className="catalog-demo-feedback" role="status" aria-live="polite">{message}</p>
   </section>
   <GuardedDemo />
   <section className="family-demo-card"><h2 ref={selectedHeading} tabIndex={-1}>{t[21]}</h2>{state.selected.length?<ul className="catalog-demo-selected">{state.selected.map(id=><li key={id}><bdi>{name(id)}</bdi><button type="button" className="family-demo-secondary" disabled={!!prompt} aria-label={`${t[24]}: ${name(id)}`} onClick={e=>{opener.current=e.currentTarget;dispatch({type:'clear-message'});setPrompt({kind:'remove',game:id,revision:state.revision})}}>{t[24]}</button></li>)}</ul>:<p>{t[22]}</p>}</section>
  </div><aside className="family-demo-card"><h2>{t[14]}</h2><p>{t[17]}</p><button type="button" className="family-demo-secondary" onClick={()=>{dispatch({type:'toggle-review'});setPage(0)}}>{state.withdrawn?t[16]:t[15]}</button></aside></div>
 </main>;
}
