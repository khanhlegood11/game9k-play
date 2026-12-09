'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const id='11111111-1111-4111-8111-111111111111',env=name=>({SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fictional'})[name];
const headers={authorization:'Bearer fictional','content-type':'application/json'};
const request=body=>new Request('https://edge.invalid',{method:'POST',headers,body});
function stream(){let cancelled=false;return {body:new ReadableStream({pull(c){c.enqueue(new Uint8Array(40000))},cancel(){cancelled=true}}),isCancelled:()=>cancelled}}
function badResponses(){const s=stream();return [{value:new Response(s.body,{headers:{'content-type':'application/json'}}),cancelled:s.isCancelled},...[
 new Response('{}',{headers:{'content-type':'text/html'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':'65537'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':'-1'}}),new Response(new Uint8Array([255]),{headers:{'content-type':'application/json'}}),new Response('{',{headers:{'content-type':'application/json'}}),Response.redirect('https://elsewhere.invalid')].map(value=>({value}))]}
for(const edge of ['check-publication','reconcile-submission'])test(`${edge} bounds incoming and upstream JSON without persisting malformed results`,async()=>{
 const {handle}=await import(`../supabase/functions/${edge}/index.ts`);let calls=0;
 let res=await handle(request(JSON.stringify({id,extra:'x'.repeat(65536)})),env,async()=>{calls++;return Response.json({})});assert.equal(res.status,400);assert.equal(calls,0);
 for(const {value,cancelled} of badResponses()){
  let writes=0;res=await handle(request(JSON.stringify({id})),env,async url=>{if(url.startsWith('https://db.invalid'))writes++;return value});assert.equal(res.status,503);assert.equal(writes,0);if(cancelled)assert.equal(cancelled(),true);
 }
});
test('invalid publication database reply is uncertain after a dispatched write',async()=>{
 const {handle}=await import('../supabase/functions/check-publication/index.ts');let writes=0;
 const res=await handle(request(JSON.stringify({id})),env,async url=>url.startsWith('https://db.invalid')?(writes++,new Response('x'.repeat(65537),{headers:{'content-type':'application/json'}})):Response.json({verified:true,checkedAt:new Date().toISOString()}));
 assert.equal(res.status,503);assert.equal(writes,1);
});
test('bounded reader accepts the limit and rejects malformed length or missing JSON content type',async()=>{
 const {readBoundedJson}=await import('../supabase/functions/_shared/bounded-json.ts');
 const data='"'+'x'.repeat(65534)+'"';assert.equal((await readBoundedJson(new Response(data,{headers:{'content-type':'application/json; charset=utf-8'}}))).length,65534);
 for(const response of [new Response(data+' ' ,{headers:{'content-type':'application/json'}}),new Response('{}'),new Response('{}',{headers:{'content-type':'application/json','content-length':'invalid'}})])await assert.rejects(readBoundedJson(response),/Invalid JSON body/);
});
