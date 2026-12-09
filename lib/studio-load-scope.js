'use strict';
const {waitForAbortable}=require('./progress-abort-wait');
// Bounded local waiting. For writes, an abort is an uncertain outcome: it
// does not imply server rollback, and callers must not automatically retry.
function createStudioLoadScope(timeoutMs=20000){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Invalid load deadline');
 const controller=new AbortController();let timedOut=false,finished=false;
 const timer=setTimeout(()=>{timedOut=true;controller.abort()},timeoutMs);
 function cancel(){controller.abort()}
 function finish(){if(finished)return;finished=true;clearTimeout(timer);controller.abort()}
 return {signal:controller.signal,wait:fn=>waitForAbortable(controller.signal,fn),cancel,finish,didTimeout:()=>timedOut};
}
module.exports={createStudioLoadScope};
