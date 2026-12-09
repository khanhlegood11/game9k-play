'use strict';
// The review log is shown to the studio that owns the profile and to admins.
// Copy, wiring and the view model are checked here; the database behaviour is
// covered by studio-review-log-db.test.js.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const languages=Object.keys(require('../data/studio-translations.json')).sort();
const history=require('../data/studio-history-translations.json');
const {eventLabel,changedLabel,sortHistory,historyNote,EVENT_KEYS,HISTORY_COLUMNS}=require('../lib/studio-history');

test('review-log copy covers the same 12 languages as the rest of the studio',()=>{
  assert.deepEqual(Object.keys(history).sort(),languages);
  for(const [lang,values] of Object.entries(history)){
    assert.equal(values.length,16,lang);
    assert.ok(values.every((value)=>typeof value==='string'&&value.trim()),lang);
  }
});

test('every event type the trigger writes has a label in every language',()=>{
  for(const lang of languages){
    for(const type of Object.keys(EVENT_KEYS)){
      const label=eventLabel(history[lang],type);
      assert.ok(label&&label!==type,`${lang}: ${type} has no label`);
    }
    // An unknown event type is shown as-is instead of disappearing.
    assert.equal(eventLabel(history[lang],'something_new'),'something_new');
  }
});

test('a timeline event says what changed and why',()=>{
  const en=history.en,list=(names)=>new Intl.ListFormat('en').format(names);
  assert.equal(changedLabel(en,['name','website'],list),'name and website');
  // Events without a field change say so instead of showing an empty sentence.
  assert.equal(changedLabel(en,[],list),en[14]);
  assert.equal(changedLabel(en,null,list),en[14]);
  // Only a rejection or suspension carries a reason, and it is never blank.
  assert.equal(historyNote({event_type:'rejected',note:'Too vague'}),'Too vague');
  assert.equal(historyNote({event_type:'suspended',note:'Impersonation'}),'Impersonation');
  assert.equal(historyNote({event_type:'approved',note:'x'}),null);
  assert.equal(historyNote({event_type:'rejected',note:null}),null);
});

test('the timeline is newest first even when the server order ties',()=>{
  const at='2026-12-09T10:00:00Z';
  const sorted=sortHistory([
    {id:1,created_at:at},{id:3,created_at:at},{id:2,created_at:'2026-12-08T10:00:00Z'},
  ]);
  assert.deepEqual(sorted.map((row)=>row.id),[3,1,2]);
  assert.deepEqual(sortHistory(null),[]);
});

test('the studio panel and the admin panel both read the log',()=>{
  const studio=fs.readFileSync('app/components/studio-profile.js','utf8');
  assert.match(studio,/import StudioHistory from '\.\/studio-history'/);
  assert.match(studio,/<StudioHistory client=\{client\} lang=\{lang\} studioId=\{profile\.id\} \/>/);
  const admin=fs.readFileSync('app/components/studio-admin.js','utf8');
  // One summary call for the list, and a detail panel opened per profile.
  assert.match(admin,/client\.rpc\('game9k_studio_history_summary'\)/);
  assert.match(admin,/aria-expanded=\{openHistory === row\.id\}/);
  assert.match(admin,/<StudioHistory client=\{client\} lang=\{lang\} studioId=\{row\.id\} \/>/);
  // A failing summary must not hide the profiles themselves.
  assert.match(admin,/catch \{ \/\* the list stays usable without the summary \*\/ \}/);
  const timeline=fs.readFileSync('app/components/studio-history.js','utf8');
  // Read-only: the log is appended by a database trigger, never by the browser.
  assert.doesNotMatch(timeline,/\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  assert.match(timeline,/\.eq\('studio_id', studioId\)/);
  assert.ok(HISTORY_COLUMNS.includes('changed_fields'));
});
