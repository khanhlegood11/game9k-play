'use strict';
// In-memory UX examples only. No reviewer identity, approval or DB authority.
const SAMPLE_GAMES=Object.freeze(['A','B','C']);
const initialReviewDemoState={catalogEpoch:1,reviews:{},history:[],intent:{A:0,B:0,C:0},message:null};
function validReviewNote(value){
 if(typeof value!=='string')return false;const trimmed=value.replace(/^ +| +$/g,'');
 return [...trimmed].length>=1&&[...trimmed].length<=500&&!/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}
function reviewDemoReducer(state,action){
 switch(action.type){
  case 'catalog-change': return {...state,catalogEpoch:state.catalogEpoch+1,message:'catalogChanged'};
  case 'decide':{
   const {game,approved,note,catalogEpoch,intent,confirmed}=action;
   if(!SAMPLE_GAMES.includes(game)||typeof approved!=='boolean'||confirmed!==true||!validReviewNote(note))return state;
   if(catalogEpoch!==state.catalogEpoch||intent!==state.intent[game])return {...state,message:'stale'};
   const entry={id:state.history.length+1,game,approved,note:note.replace(/^ +| +$/g,''),catalogEpoch};
   return {...state,reviews:{...state.reviews,[game]:{approved,catalogEpoch}},intent:{...state.intent,[game]:intent+1},history:[entry,...state.history],message:'saved'};
  }
  case 'clear-message':return state.message===null?state:{...state,message:null};
  default:return state;
 }
}
module.exports={initialReviewDemoState,reviewDemoReducer,validReviewNote,SAMPLE_GAMES};
