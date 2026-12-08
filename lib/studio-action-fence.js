'use strict';
// Local UI race fence, not server authorization or cancellation of a write.
function createStudioActionFence(){
 let active=true,identity=null,revision=0;
 function update(id){if(!active)throw Error('Session unavailable');const next=typeof id==='string'&&id?id:null;if(next===identity)return false;identity=next;revision++;return true}
 function capture(expected){if(!active||(expected??null)!==identity)return null;const observed=revision;return ()=>active&&identity===(expected??null)&&revision===observed}
 function dispose(){active=false;identity=null;revision++}
 return {update,capture,dispose};
}
module.exports={createStudioActionFence};
