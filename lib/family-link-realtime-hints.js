'use strict';
// Experimental invalidation hints only. Never use events as an authorization decision.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createFamilyLinkRealtimeHints({client,topic,linkId}={}){
 if(!client||typeof client.channel!=='function'||typeof client.removeChannel!=='function'||typeof topic!=='string'||!/^family-hints-[a-zA-Z0-9_-]{1,80}$/.test(topic)||typeof linkId!=='string'||!UUID.test(linkId))throw Error('Family hints unavailable');
 let channel=null,ready=false,closed=false,generation=0;
 const callbacks=new Set(),observers=new Set();
 function notify(set){for(const fn of [...set])try{fn()}catch{}}
 function invalidate(){ready=false;generation++;notify(callbacks)}
 function status(value){
  if(closed)return;
  // A repeated join can follow a gap: invalidate old data before marking ready.
  const observed=generation+1;invalidate();
  if(closed||generation!==observed)return;
  if(value==='SUBSCRIBED')ready=true;
  else if(value==='CHANNEL_ERROR'||value==='TIMED_OUT'||value==='CLOSED'){closed=true;cleanup()}
  notify(observers);
  if(closed){callbacks.clear();observers.clear()}
 }
 function change(){
  if(closed)return;
  const wasReady=ready,observed=generation+1;invalidate();
  if(!closed&&generation===observed)ready=wasReady;
  notify(observers);
 }
 function cleanup(){if(channel){const old=channel;channel=null;try{Promise.resolve(client.removeChannel(old)).catch(()=>{})}catch{}}}
 function dispose(){if(closed)return;closed=true;invalidate();cleanup();notify(observers);callbacks.clear();observers.clear()}
 try{
  channel=client.channel(topic,{config:{postgres_changes_options:{wait:true}}});
  if(!channel||typeof channel.on!=='function'||typeof channel.subscribe!=='function')throw Error('Invalid channel');
  channel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'game9k_family_links',filter:`id=eq.${linkId}`},change);
  channel.subscribe(status);
  // A synchronous terminal callback can run inside subscribe().
  if(closed)cleanup();
 }catch{dispose();throw Error('Family hints unavailable')}
 function subscribeLink(id,fn){
  if(closed||!ready||typeof id!=='string'||!UUID.test(id)||id!==linkId||typeof fn!=='function')throw Error('Family hints unavailable');
  callbacks.add(fn);return ()=>callbacks.delete(fn);
 }
 function subscribeStatus(fn){if(closed||typeof fn!=='function')throw Error('Family hints unavailable');observers.add(fn);return ()=>observers.delete(fn)}
 return {subscribeLink,subscribeStatus,isReady:()=>!closed&&ready,dispose};
}
module.exports={createFamilyLinkRealtimeHints};
