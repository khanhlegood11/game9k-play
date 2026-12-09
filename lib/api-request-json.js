'use strict';
// Limit local buffering of small Studio/Admin API inputs. This is not a request
// authentication, rate limiting, or a platform-level connection timeout.
const {waitForAbortable}=require('./progress-abort-wait');
const MAX_REQUEST_BYTES=16*1024;
const REQUEST_BODY_TIMEOUT_MS=10000;
async function readApiRequestJson(request,{timeoutMs=REQUEST_BODY_TIMEOUT_MS}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>REQUEST_BODY_TIMEOUT_MS)throw Error('Invalid request');
 const type=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 const length=request.headers.get('content-length');
 if(type!=='application/json'||!request.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_REQUEST_BYTES))){
  if(request.body)void request.body.cancel().catch(()=>{});
  throw Error('Invalid request');
 }
 const reader=request.body.getReader();let size=0;const chunks=[];
 const controller=new AbortController();
 const onAbort=()=>controller.abort();
 const timer=setTimeout(onAbort,timeoutMs);
 try{
  request.signal?.addEventListener('abort',onAbort,{once:true});
  if(request.signal?.aborted)controller.abort();
  while(true){const {done,value}=await waitForAbortable(controller.signal,()=>reader.read());if(done)break;
   if(!(value instanceof Uint8Array))throw Error('Invalid request');
   size+=value.byteLength;if(size>MAX_REQUEST_BYTES)throw Error('Invalid request');chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{void reader.cancel().catch(()=>{});throw Error('Invalid request')}finally{clearTimeout(timer);request.signal?.removeEventListener('abort',onAbort);reader.releaseLock()}
}
module.exports={readApiRequestJson,MAX_REQUEST_BYTES,REQUEST_BODY_TIMEOUT_MS};
