'use strict';
// Shared URL parsing rule for Studio and server-side catalog generation.
// It does not verify ownership, content, reachability or safety of the host.
function isSubmissionUrl(value){
 if(typeof value!=='string'||value.length>2048||/\s/.test(value))return false;
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password}catch{return false}
}
// The existing database constraint additionally requires this literal prefix.
function isStudioInputUrl(value){return typeof value==='string'&&value.startsWith('https://')&&isSubmissionUrl(value)}
module.exports={isSubmissionUrl,isStudioInputUrl};
