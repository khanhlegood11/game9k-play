#!/usr/bin/env node
'use strict';
// Read-only local diagnostic, not a production verifier or deployment check.
const {execFile}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const {readGithubSourceCatalogWithTitles,verifyGithubLabelProducer}=require('../lib/progress-catalog-readers');
const {createProgressCatalogLabelManifest}=require('../lib/progress-catalog-label-provenance');
const SHA=/^[0-9a-f]{40}$/;
const PREFIX='/repos/khanhlegood2/giochi-playcombo/contents/';
const FILES=new Set(['index.html','scripts/catalog-maintenance.js','scripts/prepare-next.js','app/api/progress-label-catalog-manifest/route.js','lib/progress-catalog-label-provenance.js','lib/progress-game-key.js']);
const MAX_OUTPUT=6*1024*1024;
// gh's raw output can render certain control-escape sequences for terminal
// safety; read the base64 JSON field and decode bytes instead. No shell, no
// credential argument, no response/error contents logged. Requires gh auth.
function createGithubCliFetch(sha,run=execFile){
 if(typeof sha!=='string'||!SHA.test(sha)||typeof run!=='function')throw Error('Catalog source check unavailable');
 return async(url,opts)=>{
  let u;try{u=new URL(url)}catch{throw Error('Catalog source check unavailable')}
  const name=u.pathname.startsWith(PREFIX)?u.pathname.slice(PREFIX.length):'';
  if(u.origin!=='https://api.github.com'||u.username||u.password||u.hash||!FILES.has(name)||u.search!==`?ref=${sha}`||opts?.method!=='GET'||opts?.redirect!=='error'||opts?.headers?.Accept!=='application/vnd.github.raw+json'||!opts.signal||opts.signal.aborted)throw Error('Catalog source check unavailable');
  const output=await new Promise((resolve,reject)=>{
   run('gh',['api',`${u.pathname}${u.search}`,'--jq','.content'],{encoding:'utf8',maxBuffer:MAX_OUTPUT,timeout:15000,windowsHide:true,signal:opts.signal},(error,stdout)=>error?reject(Error('Catalog source check unavailable')):resolve(stdout));
  });
  if(typeof output!=='string'||output.length>MAX_OUTPUT||!/^[A-Za-z0-9+/=\r\n]+$/.test(output))throw Error('Catalog source check unavailable');
  const encoded=output.replace(/[\r\n]/g,'');
  if(!encoded||encoded.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))throw Error('Catalog source check unavailable');
  const body=Buffer.from(encoded,'base64');if(body.toString('base64')!==encoded)throw Error('Catalog source check unavailable');
  return new Response(body,{headers:{'content-type':'application/vnd.github.raw+json'}});
 };
}
/** A source comparison only; SHA must be independently chosen/verified. */
async function checkCatalogSource({sha,games,fetchImpl}){
 if(typeof sha!=='string'||!SHA.test(sha)||typeof fetchImpl!=='function')throw Error('Catalog source check unavailable');
 const [source]=await Promise.all([readGithubSourceCatalogWithTitles(sha,fetchImpl),verifyGithubLabelProducer(sha,fetchImpl)]);
 const fake={id:'dpl_sourcecheck',sha,branch:'main',environment:'production'};
 const local=createProgressCatalogLabelManifest(games,fake).games,remote=createProgressCatalogLabelManifest(source,fake).games;
 if(local.length!==remote.length||local.some((v,i)=>v.url!==remote[i].url||v.titolo!==remote[i].titolo))throw Error('Catalog source check unavailable');
 return {sha,count:remote.length};
}
async function main(){
 const sha=process.argv[2];if(process.argv.length!==3||!SHA.test(sha||''))throw Error('Catalog source check unavailable');
 const games=JSON.parse(await fs.readFile(path.join(__dirname,'..','data/games.json'),'utf8'));
 const result=await checkCatalogSource({sha,games,fetchImpl:createGithubCliFetch(sha)});
 console.log(`Source matches local catalog: ${result.count} entries at ${result.sha}. This does not verify production deployment or game safety.`);
}
if(require.main===module)main().catch(()=>{console.error('Catalog source check unavailable. Verify gh access, SHA, source pins and local catalog.');process.exitCode=1});
module.exports={createGithubCliFetch,checkCatalogSource};
