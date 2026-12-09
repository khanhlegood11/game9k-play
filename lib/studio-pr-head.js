'use strict';
// Client-side review hint only; GitHub's expected-SHA check remains authoritative.
const {isCanonicalPRUrl}=require('./studio-pr-response');
const sha=/^[0-9a-f]{40}$/i;
function reviewedHead(heads,item){
 const head=typeof item?.id==='string'?heads?.[item.id]:null;
 return item?.status==='pr_open' && isCanonicalPRUrl(item.pr_url) && head?.url===item.pr_url && typeof head.sha==='string' && sha.test(head.sha) ? head.sha : null;
}
function retainReviewedHeads(heads,items){
 if(!Array.isArray(items))return {};
 const counts=new Map();for(const item of items)if(typeof item?.id==='string')counts.set(item.id,(counts.get(item.id)||0)+1);
 const kept={};for(const item of items){if(counts.get(item?.id)!==1)continue;const value=reviewedHead(heads,item);if(value)kept[item.id]={url:item.pr_url,sha:value}}
 return kept;
}
module.exports={reviewedHead,retainReviewedHeads};
