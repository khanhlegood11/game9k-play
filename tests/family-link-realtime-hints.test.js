const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createFamilyLinkRealtimeHints}=require('../lib/family-link-realtime-hints');
const {createFamilyActivityView}=require('../lib/family-activity-view');
const link='33333333-3333-4333-8333-333333333333',user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',version='44444444-4444-4444-8444-444444444444';
function harness(){
 let status,change,removed=0;const channel={on(type,filter,fn){assert.equal(type,'postgres_changes');assert.deepEqual(filter,{event:'UPDATE',schema:'public',table:'game9k_family_links',filter:`id=eq.${link}`});change=fn;return this},subscribe(fn){status=fn;return this}};
 const client={channel(topic,config){assert.equal(topic,'family-hints-unique');assert.deepEqual(config,{config:{postgres_changes_options:{wait:true}}});return channel},removeChannel(c){assert.equal(c,channel);removed++;return Promise.resolve('ok')}};
 return {client,status:x=>status(x),change:()=>change({secret:'ignored'}),get removed(){return removed}};
}
function create(h){return createFamilyLinkRealtimeHints({client:h.client,topic:'family-hints-unique',linkId:link})}
test('gates link subscription on channel readiness and invalidates on every change',()=>{
 const h=harness(),m=create(h);assert.equal(m.isReady(),false);assert.throws(()=>m.subscribeLink(link,()=>{}));let states=0;const stop=m.subscribeStatus(()=>states++);
 h.status('SUBSCRIBED');assert.equal(m.isReady(),true);assert.throws(()=>m.subscribeLink(user,()=>{}));let changes=0;const unsubscribe=m.subscribeLink(link,()=>{changes++;assert.equal(m.isReady(),false)});
 h.change();assert.equal(changes,1);assert.equal(m.isReady(),true);h.status('SUBSCRIBED');assert.equal(changes,2);assert.equal(m.isReady(),true);
 unsubscribe();h.change();assert.equal(changes,2);assert.ok(states>=3);stop();m.dispose();assert.equal(h.removed,1);assert.equal(m.isReady(),false);h.status('SUBSCRIBED');assert.equal(m.isReady(),false);m.dispose();assert.equal(h.removed,1);
});
test('error, timeout and close are terminal and require a new monitor',()=>{
 for(const code of ['CHANNEL_ERROR','TIMED_OUT','CLOSED']){const h=harness(),m=create(h);h.status('SUBSCRIBED');let n=0;m.subscribeLink(link,()=>n++);h.status(code);assert.equal(n,1);assert.equal(m.isReady(),false);assert.equal(h.removed,1);h.status('SUBSCRIBED');assert.equal(m.isReady(),false);assert.throws(()=>m.subscribeLink(link,()=>{}));}
});
test('synchronous failure and registration errors do not leave channels behind',()=>{
 const h=harness();const original=h.client.channel;h.client.channel=(...args)=>{const c=original(...args);c.subscribe=fn=>{fn('CHANNEL_ERROR');return c};return c};const m=create(h);assert.equal(m.isReady(),false);assert.equal(h.removed,1);m.dispose();
 const x=harness(),old=x.client.channel;x.client.channel=(...args)=>{const c=old(...args);c.on=()=>{throw Error('bad')};return c};assert.throws(()=>create(x),/unavailable/);assert.equal(x.removed,1);
 assert.throws(()=>createFamilyLinkRealtimeHints({client:x.client,topic:'private-id'}),/unavailable/);
});
test('reentrant failure during a change cannot restore readiness',()=>{
 const h=harness(),m=create(h);h.status('SUBSCRIBED');m.subscribeLink(link,()=>h.status('CLOSED'));h.change();assert.equal(m.isReady(),false);assert.equal(h.removed,1);
});
test('integrates with view: change clears the old read and reconnect cannot reinstate it',async()=>{
 const h=harness(),m=create(h);const context={getContext:()=>({enabled:true,userId:user,epoch,revision:1}),subscribe:()=>()=>{}};
 const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({abortSignal:async()=>({data:{id:link,parent_id:user,activity_sharing_enabled:true,activity_sharing_version:version}})})})})}),rpc:()=>({abortSignal:async()=>({data:{participation_points:'1',starts:[]}})})};
 const view=createFamilyActivityView({client,context,subscribeLink:m.subscribeLink});assert.equal(view.selectLink(link),false);h.status('SUBSCRIBED');assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),true);
 h.change();assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(await view.refresh(),false);assert.equal(view.selectLink(link),true);assert.equal(await view.refresh(),true);
 h.status('TIMED_OUT');assert.deepEqual(view.getSnapshot(),{status:'hidden'});assert.equal(view.selectLink(link),false);h.status('SUBSCRIBED');assert.equal(await view.refresh(),false);view.dispose();m.dispose();
});
test('installed Supabase channel builder receives the intended binding without opening a socket',()=>{
 const {createClient}=require('@supabase/supabase-js');const c=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const original=c.channel.bind(c);let channel;
 c.channel=(...args)=>{channel=original(...args);channel.subscribe=()=>channel;return channel};let removed=false;c.removeChannel=async ch=>{assert.equal(ch,channel);removed=true;return 'ok'};
 const monitor=createFamilyLinkRealtimeHints({client:c,topic:'family-hints-real-builder',linkId:link});
 assert.equal(channel.params.config.postgres_changes_options.wait,true);assert.deepEqual(channel.bindings.postgres_changes[0].filter,{event:'UPDATE',schema:'public',table:'game9k_family_links',filter:`id=eq.${link}`});
 monitor.dispose();assert.equal(removed,true);
});
