// Edge-only JSON reader. Abort/cancel bounds local buffering, not remote writes.
// Content-Length is only a hint; decoded stream bytes are counted independently.
const MAX_BYTES=65536;
async function readBoundedJson(message: Request | Response): Promise<any> {
  const type=message.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const length=message.headers.get('content-length');
  if(type!=='application/json'||!message.body||('redirected' in message && message.redirected===true)||
     (length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))){
    if(message.body) void message.body.cancel().catch(()=>{});
    throw Error('Invalid JSON body');
  }
  const reader=message.body.getReader();let size=0;const chunks: Uint8Array[]=[];
  try {
    while(true){const {done,value}=await reader.read();if(done)break;
      if(!(value instanceof Uint8Array))throw Error('Invalid body');
      size+=value.byteLength;if(size>MAX_BYTES)throw Error('Body too large');chunks.push(value);
    }
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }catch{
    void reader.cancel().catch(()=>{});throw Error('Invalid JSON body');
  }finally{reader.releaseLock()}
}
export {readBoundedJson};
