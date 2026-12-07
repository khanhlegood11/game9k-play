'use strict';
// Isolated browser prototype. Not wired to dispatch, UI, authentication or SQL.
const {captureSuggestionFence}=require('./family-suggestion-version-fence');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STORE='fences',DB='game9k-family-suggestion-recovery-v1';
const invalid=()=>Error('Suggestion journal unavailable');
function normal(value){const c=captureSuggestionFence(value);return Object.freeze({userId:c.userId.toLowerCase(),epoch:c.epoch.toLowerCase(),linkId:c.linkId.toLowerCase(),version:c.version.toLowerCase()})}
function key(userId,linkId){if(typeof userId!=='string'||typeof linkId!=='string'||!UUID.test(userId.toLowerCase())||!UUID.test(linkId.toLowerCase()))throw invalid();return [userId.toLowerCase(),linkId.toLowerCase()]}
function parse(row,userId,linkId){
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='epoch,linkId,operationId,userId,version'||typeof row.operationId!=='string'||!UUID.test(row.operationId))throw invalid();
 const c=normal(row);if(c.userId!==userId||c.linkId!==linkId||Object.keys(c).some(k=>row[k]!==c[k]))throw invalid();
 return Object.freeze({...c,operationId:row.operationId});
}
/**
 * Uses same-origin IndexedDB, not secure against XSS, storage tampering,
 * eviction, browser crashes, profile clearing or other devices. No timeout
 * implies a hung store blocks progress. Host must reauthenticate, revalidate,
 * serialize workflows and perform the conditional SQL fence before clearing.
 * A local journal cannot prove an RPC committed or prevent other clients from
 * bypassing it. Never store game, title, email, token or child details here.
 */
function openSuggestionRecoveryJournal({indexedDB=globalThis.indexedDB,cryptoApi=globalThis.crypto}={}){
 return new Promise((resolve,reject)=>{
  if(!indexedDB||typeof indexedDB.open!=='function'||!cryptoApi||typeof cryptoApi.randomUUID!=='function'){reject(invalid());return}
  let open,settled=false;try{open=indexedDB.open(DB,1)}catch{reject(invalid());return}
  const fail=()=>{if(!settled){settled=true;reject(invalid())}};
  open.onupgradeneeded=()=>{try{const db=open.result;if(db.objectStoreNames.contains(STORE))throw invalid();db.createObjectStore(STORE,{keyPath:['userId','linkId']})}catch{try{open.transaction.abort()}catch{};fail()}};
  open.onerror=fail;open.onblocked=fail;
  open.onsuccess=()=>{
   const db=open.result;if(settled){db.close();return}settled=true;
   if(!db.objectStoreNames.contains(STORE)){db.close();reject(invalid());return}
   let closed=false;db.onversionchange=()=>{closed=true;db.close()};
   // Result is returned only after transaction completion, not request success.
   function transact(mode,work){return new Promise((done,no)=>{
    if(closed){no(invalid());return}let tx,result;try{tx=db.transaction(STORE,mode);work(tx.objectStore(STORE),v=>{result=v})}catch{try{tx?.abort()}catch{};no(invalid());return}
    tx.oncomplete=()=>done(result);tx.onabort=()=>no(invalid());tx.onerror=()=>{};
   })}
   resolve(Object.freeze({
    async reserve(value){const c=normal(value);const operationId=cryptoApi.randomUUID().toLowerCase();if(!UUID.test(operationId))throw invalid();const record=Object.freeze({...c,operationId});
     await transact('readwrite',store=>{store.add(record)});return record},
    async read(userId,linkId){const [u,l]=key(userId,linkId);return transact('readonly',(store,set)=>{const request=store.get([u,l]);request.onsuccess=()=>{try{set(request.result===undefined?null:parse(request.result,u,l))}catch{try{request.transaction.abort()}catch{}}}})},
    // Only after the host has safely reconciled. Comparison prevents a late
    // release from deleting a later reservation at the same account/link key.
    async release(value){const [u,l]=key(value?.userId,value?.linkId),expected=parse(value,u,l);return transact('readwrite',(store,set)=>{const request=store.get([u,l]);request.onsuccess=()=>{try{if(request.result===undefined){set(false);return}const actual=parse(request.result,u,l);if(Object.keys(actual).some(k=>actual[k]!==expected[k])){set(false);return}store.delete([u,l]);set(true)}catch{try{request.transaction.abort()}catch{}}}})},
    close(){if(!closed){closed=true;db.close()}}
   }));
  };
 });
}
module.exports={openSuggestionRecoveryJournal};
