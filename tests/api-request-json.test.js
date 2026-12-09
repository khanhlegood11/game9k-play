'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {readApiRequestJson,MAX_REQUEST_BYTES}=require('../lib/api-request-json');
const {isCanonicalPRUrl}=require('../lib/studio-pr-response');
const id='11111111-1111-4111-8111-111111111111',sha='a'.repeat(40),url='https://github.com/khanhlegood2/giochi-playcombo/pull/42';
const headers={authorization:'Bearer fictional','content-type':'application/json'};
const request=(body,h=headers)=>new Request('https://example.invalid/api',{method:'POST',headers:h,body});
function runner(path){
 let calls=0;const createClient=()=>{calls++;throw Error('sentinel')};
 const sandbox={readApiRequestJson,isCanonicalPRUrl,createClient,configFromEnv:()=>({}),Response,console,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'fictional',NEXT_PUBLIC_SUPABASE_ANON_KEY:'fictional'}}};
 const source=fs.readFileSync(path,'utf8').replace(/^import .*;\n/gm,'').replace(/export const /g,'const ').replace('export async function POST','async function POST')+'\nthis.handler=POST;';vm.runInNewContext(source,sandbox);
 return {run:sandbox.handler,calls:()=>calls};
}
const paths=['app/api/admin/create-pr/route.js','app/api/admin/manage-pr/route.js','app/api/submission/publication/route.js','app/api/submission/reconcile/route.js'];
for(const path of paths)test(`${path} rejects invalid JSON before contacting services`,async()=>{
 const r=runner(path);
 for(const req of [request(JSON.stringify({id,extra:'a'.repeat(MAX_REQUEST_BYTES)})),request('{'),request('{}',{...headers,'content-length':'16385'}),request('{}',{...headers,'content-type':'text/plain'}),request(new Uint8Array([255]))]){
  assert.equal((await r.run(req)).status,400);assert.equal(r.calls(),0);
 }
 const body=path.includes('manage-pr')?{id,action:'merge',sha,expectedUrl:url,note:'遊'.repeat(1000)}:{id};
 await assert.rejects(r.run(request(JSON.stringify(body))),/sentinel/);assert.equal(r.calls(),1);
});
test('byte limit is applied to the stream independently of Content-Length and UTF-8 errors',async()=>{
 const exact='"'+'x'.repeat(MAX_REQUEST_BYTES-2)+'"';assert.equal((await readApiRequestJson(request(exact))).length,MAX_REQUEST_BYTES-2);
 const encoder=new TextEncoder();let cancelled=false;const stream=new ReadableStream({pull(c){c.enqueue(encoder.encode('x'.repeat(9000)))},cancel(){cancelled=true}});
 const req=new Request('https://example.invalid/api',{method:'POST',headers,body:stream,duplex:'half'});await assert.rejects(readApiRequestJson(req),/Invalid request/);assert.equal(cancelled,true);
 for(const bad of [request(exact+' '),request(new Uint8Array([255])),request('{}',{...headers,'content-length':'oops'})])await assert.rejects(readApiRequestJson(bad),/Invalid request/);
});
