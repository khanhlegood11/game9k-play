'use client';
import {useEffect,useRef,useState} from 'react';
import {useLanguage} from '../components/language';
import translations from '../../data/family-guarded-demo-translations.json';
import {createGuardedDemo} from '../../lib/family-guarded-demo-mock';

// This panel uses fictional in-memory adapters only. It never calls Supabase.
export default function GuardedDemo(){
 const {lang}=useLanguage(),t=translations[lang];const model=useRef(null),view=useRef(null),alive=useRef(false),pending=useRef(false),controller=useRef(null),heading=useRef(null),previewButton=useRef(null),recoverButton=useRef(null),hadPreview=useRef(false);
 const [enabled,setEnabled]=useState(false),[preview,setPreview]=useState(false),[busy,setBusy]=useState(false),[lose,setLose]=useState(false),[message,setMessage]=useState(null),[needsRecovery,setNeedsRecovery]=useState(false);
 useEffect(()=>{alive.current=true;try{model.current=createGuardedDemo(navigator.locks);setEnabled(true)}catch{setEnabled(false)}return()=>{alive.current=false;controller.current?.abort();view.current?.dispose();model.current?.dispose();model.current=null}},[]);
 useEffect(()=>{if(preview){hadPreview.current=true;heading.current?.focus()}else if(hadPreview.current){hadPreview.current=false;(needsRecovery?recoverButton.current:previewButton.current)?.focus()}},[preview,needsRecovery]);
 function startPreview(){try{view.current?.dispose();const next=model.current.makeView(t[13]);view.current=next;if(!next.preview(model.current.gameId,'direct'))throw Error('Unavailable');setMessage(null);setPreview(true)}catch{setMessage(11)}}
 function cancel(){view.current?.dispose();view.current=null;setPreview(false)}
 async function confirm(){if(pending.current||!view.current)return;pending.current=true;setBusy(true);model.current.setLose(lose);let result;try{result=await view.current.confirm()}catch{result={status:'unknown'}}finally{pending.current=false}if(!alive.current)return;view.current=null;setPreview(false);setBusy(false);setNeedsRecovery(model.current.getState().pending);setMessage(result.status==='confirmed'?7:result.status==='unknown'?8:11)}
 async function recover(){if(pending.current||!model.current)return;pending.current=true;setBusy(true);controller.current=new AbortController();let result;try{result=await model.current.recover(controller.current.signal)}catch{result={status:'unknown'}}finally{pending.current=false;controller.current=null}if(!alive.current)return;setBusy(false);setNeedsRecovery(model.current.getState().pending);setMessage(result.status==='fenced'?10:11)}
 return <section className="family-demo-card" aria-labelledby="guarded-demo-heading"><h2 id="guarded-demo-heading">{t[0]}</h2><p>{t[1]}</p>{!enabled?<p role="status">{t[12]}</p>:<>
  <label className="guarded-demo-toggle"><input type="checkbox" checked={lose} disabled={busy||preview} onChange={e=>setLose(e.target.checked)} /> {t[2]}</label>
  {!preview&&<div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" disabled={busy||needsRecovery} ref={previewButton} onClick={startPreview}>{t[3]}</button>{needsRecovery&&<button type="button" className="family-demo-action" disabled={busy} ref={recoverButton} onClick={recover}>{t[9]}</button>}</div>}
  {preview&&<div className="catalog-demo-confirm"><h3 tabIndex={-1} ref={heading}>{t[3]}</h3><p><strong><bdi>{t[13]}</bdi></strong></p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" disabled={busy} onClick={confirm}>{t[4]}</button><button type="button" className="family-demo-secondary" disabled={busy} onClick={cancel}>{t[5]}</button></div></div>}
  <p role="status" aria-live="polite">{busy?t[6]:message===null?'':t[message]}</p>
 </>}</section>;
}
