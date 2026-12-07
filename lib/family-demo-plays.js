'use strict';
// Session-only examples. Not real game launches or a scoring authority.
const SAMPLE_GAMES=Object.freeze(['Merge Royal','Falling Fruits','2048 Cube Run']);
function addSampleStart(starts,game){
 if(!Array.isArray(starts)||starts.some((item,index)=>!SAMPLE_GAMES.includes(item)||starts.indexOf(item)!==index))throw new TypeError('Invalid sample starts');
 if(!SAMPLE_GAMES.includes(game)||starts.includes(game))return starts;
 return [...starts,game];
}
module.exports={SAMPLE_GAMES,addSampleStart};
