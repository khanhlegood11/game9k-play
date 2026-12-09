'use client';
import {useEffect,useRef,useState} from 'react';
import SiteHeader from '../components/site-header';
import {useLanguage} from '../components/language';
import copy from '../../data/family-invitation-demo-translations.json';
import {createInvitationDemo} from '../../lib/family-invitation-demo-mock';
import '../family-demo/family-demo.css';

// Fictional, memory-only inputs and acceptance; no real accounts or links.
export default function InviteDemo(){
 const {lang}=useLanguage(),t=copy[lang],model=useRef(null),generation=useRef(0),active=useRef(false),operation=useRef(null),previewButton=useRef(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[hold,setHold]=useState(false),[held,setHeld]=useState(false),[result,setResult]=useState({status:'hidden'}),[failed,setFailed]=useState(false),[account,setAccount]=useState(1),[creatorRole,setCreatorRole]=useState('parent'),[consent,setConsent]=useState(false),[outcome,setOutcome]=useState(null),[unknown,setUnknown]=useState(false),[recoveryConsent,setRecoveryConsent]=useState(false);
 useEffect(()=>{
  active.current=true;
  try{const demo=createInvitationDemo({window,document,navigator});model.current=demo;const stop=demo.subscribe(()=>{if(active.current){const next=demo.getSnapshot();setResult(next);const pending=demo.hasUnknown();setUnknown(pending);if(!pending)setRecoveryConsent(false);if(next.status!=='ready')setConsent(false)}});setReady(true);return ()=>{active.current=false;generation.current++;stop();demo.dispose();model.current=null}}
  catch{setReady(false);return ()=>{active.current=false;generation.current++}}
 },[]);
 async function preview(){
  if(!model.current||busy||held||unknown)return;const observed=++generation.current;operation.current='preview';setBusy(true);setFailed(false);setOutcome(null);model.current.setDelay(hold);if(hold)setHeld(true);
  const ok=await model.current.preview();if(!active.current||generation.current!==observed)return;operation.current=null;setBusy(false);setFailed(!ok);
 }
 async function confirm(){
  if(!model.current||busy||held||!consent||result.status!=='ready')return;const observed=++generation.current;operation.current='confirm';setBusy(true);setOutcome(null);model.current.setDelay(hold);if(hold)setHeld(true);
  const reply=await model.current.confirm(true);if(!active.current||generation.current!==observed)return;operation.current=null;setBusy(false);setConsent(false);setOutcome(reply.status==='accepted'?'accepted':reply.status==='unknown'?'unknown':'unavailable');
 }
 async function recover(){
  if(!model.current||busy||held||!unknown||!recoveryConsent)return;const observed=++generation.current;operation.current='recover';setBusy(true);setOutcome(null);model.current.setDelay(hold);if(hold)setHeld(true);
  const reply=await model.current.reconcile(true);if(!active.current||generation.current!==observed)return;operation.current=null;setBusy(false);setRecoveryConsent(false);setUnknown(model.current.hasUnknown());setOutcome(reply.status==='fenced'?'fenced':reply.status==='unknown'?'unknown':'unavailable');
 }
 function dismiss(){if(!model.current||busy||held)return;model.current.dismiss();setConsent(false);setOutcome(null);setFailed(false);previewButton.current?.focus()}
 function changeRole(role){if(!model.current||busy||held||unknown||role===creatorRole)return;model.current.setCreatorRole(role);setCreatorRole(role);setConsent(false);setOutcome(null);setFailed(false)}
 function switchAccount(){generation.current++;if(operation.current==='confirm'||operation.current==='recover')setOutcome('unknown');else setOutcome(null);operation.current=null;model.current?.switchAccount();setUnknown(model.current?.hasUnknown()||false);setBusy(false);setFailed(false);setConsent(false);setRecoveryConsent(false);setAccount(n=>n===1?2:1)}
 function release(){model.current?.release();setHeld(false)}
 return <main className="family-demo"><SiteHeader /><div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div>
  <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[2]}</h1><p>{t[3]}</p></div></header>
  <section className="family-demo-card"><fieldset className="family-demo-role" disabled={!ready||busy||held||unknown}><legend>{t[24]}</legend><label><input type="radio" name="sample-creator-role" value="parent" checked={creatorRole==='parent'} onChange={()=>changeRole('parent')} /> {t[10]}</label><label><input type="radio" name="sample-creator-role" value="player" checked={creatorRole==='player'} onChange={()=>changeRole('player')} /> {t[25]}</label></fieldset><label><input type="checkbox" checked={hold} disabled={!ready||busy||held} onChange={e=>setHold(e.target.checked)} /> {t[6]}</label>
   <div className="family-demo-invite-buttons"><button ref={previewButton} type="button" className="family-demo-action" disabled={!ready||busy||held||unknown} onClick={preview}>{t[4]}</button><button type="button" className="family-demo-secondary" disabled={!ready} onClick={switchAccount}>{t[5]} <bdi>{account}</bdi></button>{held&&<button type="button" className="family-demo-secondary" onClick={release}>{t[7]}</button>}</div>
   <div role="status" aria-live="polite">{busy?<p>{t[8]}</p>:result.status==='ready'?<><p><strong>{result.role==='parent'?t[10]:t[25]}</strong></p><p>{t[11]}: <bdi>{result.nickname}</bdi></p><p>{t[14]}: <time dateTime={result.expiresAt}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(result.expiresAt))}</time></p><p>{t[12]}</p></>:<p>{outcome==='accepted'?t[17]:outcome==='unknown'?t[18]:outcome==='fenced'?t[22]:failed||outcome==='unavailable'?t[13]:t[9]}</p>}</div>
   {unknown&&<div><p>{t[19]}</p><label><input type="checkbox" checked={recoveryConsent} disabled={busy||held} onChange={e=>setRecoveryConsent(e.target.checked)} /> {t[20]}</label><div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" disabled={!recoveryConsent||busy||held} onClick={recover}>{t[21]}</button></div></div>}
   {!busy&&result.status==='ready'&&<div><p>{t[3]}</p><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /> {t[15]}</label><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" disabled={!consent||held} onClick={confirm}>{t[16]}</button><button type="button" className="family-demo-secondary" disabled={held} onClick={dismiss}>{t[23]}</button></div></div>}
  </section>
 </main>;
}
