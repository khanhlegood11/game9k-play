'use client';
import {useEffect,useRef,useState} from 'react';
import SiteHeader from '../components/site-header';
import {useLanguage} from '../components/language';
import copy from '../../data/family-invitation-demo-translations.json';
import {createInvitationDemo} from '../../lib/family-invitation-demo-mock';
import '../family-demo/family-demo.css';

// Fictional, memory-only inputs and transport. No acceptance or real accounts.
export default function InviteDemo(){
 const {lang}=useLanguage(),t=copy[lang],model=useRef(null),generation=useRef(0),active=useRef(false);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[hold,setHold]=useState(false),[held,setHeld]=useState(false),[result,setResult]=useState({status:'hidden'}),[failed,setFailed]=useState(false),[account,setAccount]=useState(1);
 useEffect(()=>{
  active.current=true;
  try{const demo=createInvitationDemo({window,document,navigator});model.current=demo;const stop=demo.subscribe(()=>{if(active.current)setResult(demo.getSnapshot())});setReady(true);return ()=>{active.current=false;generation.current++;stop();demo.dispose();model.current=null}}
  catch{setReady(false);return ()=>{active.current=false;generation.current++}}
 },[]);
 async function preview(){
  if(!model.current||busy||held)return;const observed=++generation.current;setBusy(true);setFailed(false);model.current.setDelay(hold);if(hold)setHeld(true);
  const ok=await model.current.preview();if(!active.current||generation.current!==observed)return;setBusy(false);setFailed(!ok);
 }
 function switchAccount(){generation.current++;model.current?.switchAccount();setBusy(false);setFailed(false);setAccount(n=>n===1?2:1)}
 function release(){model.current?.release();setHeld(false)}
 return <main className="family-demo"><SiteHeader /><div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div>
  <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[2]}</h1><p>{t[3]}</p></div></header>
  <section className="family-demo-card"><label><input type="checkbox" checked={hold} disabled={!ready||busy||held} onChange={e=>setHold(e.target.checked)} /> {t[6]}</label>
   <div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" disabled={!ready||busy||held} onClick={preview}>{t[4]}</button><button type="button" className="family-demo-secondary" disabled={!ready} onClick={switchAccount}>{t[5]} <bdi>{account}</bdi></button>{held&&<button type="button" className="family-demo-secondary" onClick={release}>{t[7]}</button>}</div>
   <div role="status" aria-live="polite">{busy?<p>{t[8]}</p>:result.status==='ready'?<><p><strong>{t[10]}</strong></p><p>{t[11]}: <bdi>{result.nickname}</bdi></p><p>{t[14]}: <time dateTime={result.expiresAt}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(result.expiresAt))}</time></p><p>{t[12]}</p></>:<p>{failed?t[13]:t[9]}</p>}</div>
  </section>
 </main>;
}
