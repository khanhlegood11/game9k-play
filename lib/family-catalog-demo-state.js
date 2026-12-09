'use strict';
// Fictional examples only; this state is not an authorization or review system.
const GAMES=Object.freeze(Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')));
const initialCatalogDemoState={revision:0,withdrawn:false,selected:[],message:null};
function catalogDemoReducer(state,action){
 switch(action.type){
  case 'toggle-review':return {...state,revision:state.revision+1,withdrawn:!state.withdrawn,selected:!state.withdrawn?state.selected.filter(id=>id!=='01'):state.selected,message:'changed'};
  case 'confirm':
   if(!GAMES.includes(action.game)||action.confirmed!==true)return state;
   if(action.revision!==state.revision||(action.game==='01'&&state.withdrawn))return {...state,message:'stale'};
   if(state.selected.includes(action.game))return {...state,message:'already'};
   return {...state,selected:[...state.selected,action.game],message:'sent'};
  case 'remove':
   if(!GAMES.includes(action.game)||action.confirmed!==true)return state;
   if(action.revision!==state.revision)return {...state,message:'stale'};
   if(!state.selected.includes(action.game))return {...state,message:'missing'};
   return {...state,selected:state.selected.filter(id=>id!==action.game),message:'removed'};
  case 'clear-message':return state.message===null?state:{...state,message:null};
  default:return state;
 }
}
function availableGames(state){return GAMES.filter(id=>id!=='01'||!state.withdrawn)}
module.exports={GAMES,initialCatalogDemoState,catalogDemoReducer,availableGames};
