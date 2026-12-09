'use strict';
// Limit local buffering of small Studio/Admin API inputs. This is not a request
// deadline, authentication, rate limiting, or protection against slow clients.
const MAX_REQUEST_BYTES=16*1024;
async function readApiRequestJson(request){
 const type=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 const length=request.headers.get('content-length');
 if(type!=='application/json'||!request.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_REQUEST_BYTES))){
  if(request.body)void request.body.cancel().catch(()=>{});
  throw Error('Invalid request');
 }
 const reader=request.body.getReader();let size=0;const chunks=[];
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   if(!(value instanceof Uint8Array))throw Error('Invalid request');
   size+=value.byteLength;if(size>MAX_REQUEST_BYTES)throw Error('Invalid request');chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{void reader.cancel().catch(()=>{});throw Error('Invalid request')}finally{reader.releaseLock()}
}
module.exports={readApiRequestJson,MAX_REQUEST_BYTES};
